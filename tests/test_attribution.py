"""Attribution must survive portable exports and loss of the PNG text chunks."""
from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "skills/bead-patterns/scripts"))
import bead
import bead_credits as credits
import build_gallery as gallery


class CreditsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = bead.read_json(ROOT / "library/index.json")
        cls.example = next(p for p in cls.index["patterns"] if p.get("example"))
        cls.source = ROOT / cls.example["chart"]
        cls.pattern = bead.read_json(ROOT / cls.example["pattern"])

    def test_gallery_agrees_with_every_embedded_mark(self):
        catalog = (ROOT / "gallery/catalog.js").read_text(encoding="utf-8")
        line = next(s for s in catalog.splitlines() if s.startswith("window.BEAD_CATALOG = "))
        records = json.loads(line.split(" = ", 1)[1].removesuffix(";"))
        source = gallery.collect(ROOT)
        self.assertEqual([r["id"] for r in source], [r["id"] for r in records])
        for entry, record in zip(source, records):
            with self.subTest(pattern=entry["id"]):
                self.assertEqual(credits.required(entry), credits.required(record))

    def test_stripping_metadata_then_cropping_one_edge(self):
        with Image.open(self.source) as src:
            raw = Image.frombytes("RGB", src.size, src.tobytes())
        buffer = io.BytesIO()
        raw.save(buffer, format="PNG")
        with Image.open(buffer) as stripped:
            mark = credits.read_mark(stripped)
            self.assertEqual(mark["metadata"], "absent")
            self.assertEqual(mark["copies"], 6)
            self.assertEqual(mark["watermark"], credits.mark(self.pattern, bead.matrix_hash(self.pattern)))
            self.assertEqual(mark["watermark"]["skill"], "bead-patterns")
            cropped = stripped.crop((0, 220, stripped.width, stripped.height))
            partial = credits.read_mark(cropped)
            self.assertGreaterEqual(partial["copies"], 2)
            self.assertEqual(partial["watermark"], mark["watermark"])
            with self.assertRaises(ValueError):
                credits.check_chart(stripped, self.pattern, bead.matrix_hash(self.pattern))

    def test_mismatched_author_and_model_are_rejected(self):
        with Image.open(self.source) as src:
            src.info["Author"] = "somebody else"
            self.assertEqual(credits.read_mark(src)["metadata"], "conflict")
            with self.assertRaises(ValueError):
                credits.check_chart(src, self.pattern, bead.matrix_hash(self.pattern))
        with Image.open(self.source) as src:
            with self.assertRaises(ValueError):
                credits.check_chart(src, dict(self.pattern, model="unrelated"), bead.matrix_hash(self.pattern))

    def test_only_the_margins_change_and_destroyed_marks_fail(self):
        src = Image.new("RGB", (1500, 790), (246, 244, 239))
        raw = src.copy()
        with self.assertRaises(ValueError):
            credits.read_mark(raw)
        payload = credits.mark(self.pattern, bead.matrix_hash(self.pattern))
        credits.embed(src, payload)
        region = (26, 26, src.width-26, src.height-26)
        self.assertEqual(raw.crop(region).tobytes(), src.crop(region).tobytes())
        self.assertEqual(src.getchannel("R").tobytes(), raw.getchannel("R").tobytes())
        self.assertEqual(src.getchannel("G").tobytes(), raw.getchannel("G").tobytes())
        other = raw.copy()
        credits.embed(other, dict(payload, author="Another artist"))
        area = (0, 0, 660, 30)
        src.paste(other.crop(area), area)
        with self.assertRaisesRegex(ValueError, "副本不一致"):
            credits.read_mark(src)

    def test_local_author_is_opt_in_and_overridable(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "preferences.local.json"
            with patch.object(credits, "LOCAL_PREFERENCES", path):
                sample = {}
                credits.apply(sample)
                self.assertEqual(sample, {})
                with self.assertRaisesRegex(ValueError, "图纸作者.*制图模型"):
                    credits.required(sample)
                path.write_text(json.dumps({"schema":"bead-local-preferences/v1",
                                            "default_author":"本机笔名"}), encoding="utf-8")
                credits.apply(sample)
                self.assertEqual(sample, {"author": "本机笔名"})
                credits.apply(sample, author="本次署名", model="手工校对 · Model α")
                credits.apply(sample)
                self.assertEqual(credits.required(sample)["author"], "本次署名")
        for bad in [None, "", "  ", "待填写", "\u200b", "abc\ndef", "f"*81]:
            with self.assertRaises(ValueError):
                credits.required({"author":"作者", "model":bad})

    def test_cli_credit_round_trip_and_record(self):
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            folder = Path(d)
            source = folder/"pattern.json"
            chart, preview = folder/"pattern.png", folder/"preview.png"
            library = folder/"library/index.json"
            palette = bead.load_palette()
            data = bead.new_pattern(3, palette, "小图", "check-v1", 3)
            data["grid"][1][1] = "H2"
            bead.write_json(source, data)
            args = ["render",str(source),"--out",str(chart),"--preview",str(preview)]
            with self.assertRaisesRegex(ValueError, "制图模型"):
                bead.main(args)
            self.assertFalse(chart.exists())
            self.assertEqual(bead.main([*args, "--author", "甲、乙", "--model", "纯手工"]), 0)
            self.assertEqual(bead.main(["read-mark",str(chart),"--pattern",str(source)]), 0)
            entry = bead.record_pattern(source, chart, preview, library, palette)
            self.assertEqual(entry["author"], "甲、乙")
            self.assertEqual(entry["model"], "纯手工")
            self.assertEqual(entry["matrix_sha256"], bead.matrix_hash(data))
            data.update(author="甲", model="纯手工")
            bead.write_json(source, data)
            self.assertEqual(bead.main(["read-mark",str(chart),"--pattern",str(source)]), 2)
            with self.assertRaises(ValueError):
                bead.record_pattern(source, chart, preview, library, palette)


if __name__ == "__main__":
    unittest.main()
