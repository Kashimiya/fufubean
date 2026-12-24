"""Release identity, withdrawal and end-to-end bump/record regression tests."""
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills/bead-patterns/scripts'))
import bead
import bead_credits as credits
import bead_versions as versions
import build_gallery as gallery


class EditionTests(unittest.TestCase):
    def test_numeric_order_and_resets(self):
        self.assertGreater(versions.parse("1.10.0"), versions.parse("1.9.9"))
        self.assertEqual(versions.bump("1.9.7", "minor"), "1.10.0")
        self.assertEqual(versions.bump("1.9.7", "major"), "2.0.0")
        self.assertEqual(versions.bump("1.9.7", "patch"), "1.9.8")
        for version in (1, None, "1", "1.0", "1.01.1", "v1.0.0", "1.0.0-beta", "-1.2.3"):
            with self.assertRaises(ValueError):
                versions.parse(version)

    def test_only_released_and_not_withdrawn(self):
        self.assertTrue(versions.public_entry({"feedback":"accepted"}))
        self.assertTrue(versions.public_entry({"feedback":"unreviewed","production_status":"published"}))
        for flags in ({"feedback":"saved"}, {"feedback":"unreviewed"}, {"feedback":"not-selected"},
                      {"feedback":"accepted","withdrawn":True},
                      {"feedback":"accepted","gallery_visibility":"archive-only"},
                      {"feedback":"accepted","production_status":"withdrawn"}):
            self.assertFalse(versions.public_entry(flags))

    def test_baseline_and_provenance(self):
        records = bead.read_json(ROOT / 'library/index.json')['patterns']
        seen = set()
        for r in records:
            if not versions.public_entry(r):
                continue
            versions.validate(r, public=True)
            key = (r["work_id"], versions.key(r))
            self.assertNotIn(key,seen)
            seen.add(key)
            if r.get("legacy"):
                self.assertTrue(r["source_commit"])
                self.assertLess(r["source_date"], versions.EFFECTIVE_ON)
                self.assertIsNone(r["version"])
            elif not r.get("previous_id"):
                self.assertEqual(r["version"],"1.0.0")
                self.assertGreaterEqual(r["released_on"],versions.EFFECTIVE_ON)

    def test_genuine_release_chain_and_no_in_place_edits(self):
        with TemporaryDirectory() as d, redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            root = Path(d)
            index = root/"library/index.json"
            bead.write_json(index,{"schema":"bead-library/v1","final_only": True,"patterns":[]})
            palette = bead.load_palette()
            def release(sequence,previous=None,kind=None,change=None,n=6):
                pid = "test-"+str(sequence)
                folder = root/"library/finished"/pid
                src,png,preview = [folder/p for p in ("pattern.json","pattern.png","preview.png")]
                p = bead.new_pattern(n,palette,"测试",pid)
                start = (n-sequence)//2
                p["grid"][n//2][start:start+sequence] = ["H2"]*sequence
                p.update(author="署名测试",model="纯手工",series="测试系列")
                bead.write_json(src,p)
                args=["render",str(src),"--out",str(png),"--preview",str(preview),"--adopt-terms",
                      "--release-date",versions.EFFECTIVE_ON]
                if previous:
                    args+=["--previous",str(previous),"--bump",kind,"--changes",change]
                self.assertEqual(bead.main(args),0)
                entry=bead.record_pattern(src,png,preview,index,palette,"accepted")
                with Image.open(png) as image:
                    self.assertEqual(credits.read_mark(image)["watermark"]["version"],entry["version"])
                return src
            first=release(1)
            pristine=first.with_suffix(".png").read_bytes()
            with self.assertRaises(ValueError):
                bead.main(["render",str(first),"--out",str(first.with_suffix(".png")),"--author","恶意改写"])
            self.assertEqual(pristine,first.with_suffix(".png").read_bytes())
            patch=release(2,first,"patch","补一颗")
            minor=release(3,patch,"minor","调整局部")
            with self.assertRaises(ValueError):
                release(4,minor,"minor","更换规格",n=7)
            release(4,minor,"major","更换规格",n=7)
            with self.assertRaises(ValueError):
                release(5,first,"patch","重复版本",n=7)
            batch=gallery.collect(root)
            self.assertEqual([r['version'] for r in batch],['1.0.0','1.0.1','1.1.0','2.0.0'])
            self.assertEqual([r["current"] for r in batch],[False,False,False,True])
            self.assertEqual({r["work_id"] for r in batch},{"test-1"})
            self.assertEqual({r["series"] for r in batch},{"测试系列"})
            self.assertEqual([r['version'] for r in gallery.approved(batch)],['2.0.0'])
            item=bead.read_json(index)
            item['patterns'][1]['withdrawn']=True
            bead.write_json(index,item)
            self.assertEqual([r["version"] for r in gallery.collect(root)],['1.0.0','1.1.0','2.0.0'])

    def test_user_created_pattern_needs_explicit_opt_in(self):
        single={"id":"personal","author":"署名测试","model":"纯手工"}
        versions.apply(single)
        self.assertNotIn("pattern_license",single)
        with self.assertRaisesRegex(ValueError,"公约"):
            versions.validate(single,public=True)
        versions.apply(single,adopt=True,released_on=versions.EFFECTIVE_ON)
        self.assertEqual(single["pattern_license"],versions.TERMS)


if __name__=="__main__":
    unittest.main()
