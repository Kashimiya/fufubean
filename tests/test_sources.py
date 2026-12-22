"""Public source labels are independent of pattern authors and private briefs."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "skills/bead-patterns/scripts"))
import bead
import bead_credits as credits
import build_gallery as gallery


class SourceTests(unittest.TestCase):
    def test_material_type_and_disclosure(self):
        for mode in ("image", "cursor", "cur", "ani", "sample-grid"):
            p = {"brief": {"mode": mode, "sources": ["private reference"]}}
            with self.assertRaisesRegex(ValueError, "询问"):
                credits.source_fields(p)
            p["source_credit"] = "不明来源"
            self.assertEqual(credits.source_fields(p), {"source_kind": "direct", "source_credit": "不明来源"})
        for kind in ("adapted", "inspired"):
            self.assertEqual(credits.source_fields({"mode": "image", "source_kind": kind}), {"source_kind": kind})
        for credit in ("用户供图", "photo.jpg", "a\nb", r"C:\private\avatar", "/tmp/original"):
            with self.assertRaises(ValueError):
                credits.source_fields({"source_credit": credit})
        for url in ("javascript:alert(1)", "file:///photo.jpg", "https://user:pass@host/"):
            with self.assertRaises(ValueError):
                credits.source_fields({"source_credit": "示例", "source_url": url})

    def test_cli_missing_source_and_round_trip(self):
        with TemporaryDirectory() as d, redirect_stdout(StringIO()), redirect_stderr(StringIO()) as notices:
            folder = Path(d)
            src, matrix, sheet, preview = [folder / n for n in ("input.png", "pattern.json", "pattern.png", "preview.png")]
            Image.new("RGB", (48, 48), "#ffffff").save(src)
            bead.main(["convert", str(src), "--size", "4", "--out", str(matrix),
                       "--author", "图纸作者甲", "--model", "纯手工"])
            self.assertIn("先询问", notices.getvalue())
            render = ["render", str(matrix), "--out", str(sheet), "--preview", str(preview)]
            with self.assertRaisesRegex(ValueError, "来源"):
                bead.main(render)
            self.assertFalse(sheet.exists())
            self.assertEqual(bead.main(render + ["--draft"]), 0)
            self.assertEqual(bead.main(render + ["--source-credit", "原画乙", "--source-url", "https://example.org/"]), 0)
            pattern = bead.read_json(matrix)
            with Image.open(sheet) as im:
                self.assertEqual(im.info["Author"], "图纸作者甲")
                self.assertEqual(im.info["Source"], "原画乙")
                self.assertEqual(im.info["SourceURL"], "https://example.org/")
                self.assertEqual(credits.read_mark(im)["watermark"]["source_credit"], "原画乙")
            entry = bead.record_pattern(matrix, sheet, preview, folder/"library/index.json", bead.load_palette())
            self.assertEqual(entry["source_credit"], "原画乙")
            gallery.verify_credits(entry, pattern, sheet, preview)
            with self.assertRaisesRegex(ValueError, "来源"):
                gallery.verify_credits(dict(entry, source_credit="被改写"), pattern, sheet, preview)

    def test_current_direct_charts_have_a_printed_source(self):
        for r in gallery.collect(ROOT):
            if r["current"] and r.get("source_kind") == "direct":
                with self.subTest(id=r["id"]), Image.open(ROOT / r["chart"]) as sheet:
                    self.assertEqual(sheet.info["Source"], r["source_credit"])
                    self.assertEqual(credits.read_mark(sheet)["watermark"]["source_credit"], r["source_credit"])


if __name__ == "__main__":
    unittest.main()
