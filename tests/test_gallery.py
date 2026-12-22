"""Run from the repository root with python -m unittest discover -s tests."""
import base64
from collections import Counter
import hashlib
from html.parser import HTMLParser
import io
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import urlsplit
from xml.etree import ElementTree
from zipfile import ZipFile

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "skills/bead-patterns/scripts"))
import build_gallery as gallery
import build_workshop_icon as icons


def parse_catalog(js):
    entries = {}
    for line in js.decode("utf-8").splitlines():
        if line.startswith(("window.BEAD_CATALOG = ", "window.BEAD_SETS = ")):
            key, value = line.removesuffix(";").split(" = ", 1)
            entries[key] = json.loads(value)
    return entries["window.BEAD_CATALOG"], entries["window.BEAD_SETS"]


def published_terms(js):
    prefix = "window.BEAD_TERMS = "
    line = next(s for s in js.decode("utf-8").splitlines() if s.startswith(prefix))
    return json.loads(line.removeprefix(prefix).removesuffix(";"))


class Dependencies(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        link = attrs.get("href" if tag == "link" else "src")
        if link:
            self.files.add(urlsplit(link).path)


class GalleryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.records, cls.sets = parse_catalog((ROOT / "gallery/catalog.js").read_bytes())
        library = gallery.read_json(ROOT / "library/index.json")
        cls.entries = {p["id"]: p for p in library["patterns"]
                       if gallery.versions.public_entry(p)}

    def test_every_cell_matches_the_source_grid(self):
        self.assertEqual(len(self.records), len(self.entries))
        self.assertEqual({r["id"] for r in self.records}, set(self.entries))
        for r in self.records:
            with self.subTest(id=r["id"]):
                entry = self.entries[r["id"]]
                matrix = gallery.read_json(ROOT / entry["pattern"])["grid"]
                colors = {bytes.fromhex(rgb[1:]): code for code, rgb, _ in r["colors"]}
                self.assertEqual(len(colors), len(r["colors"]))
                actual = [[None] * r["n"] for _ in range(r["n"])]
                left, top = r["origin"]
                thumb = base64.b64decode(r["thumb"].split(",", 1)[1], validate=True)
                with Image.open(io.BytesIO(thumb)) as image:
                    self.assertEqual(image.size, (r["width"], r["height"]))
                    pixels = image.convert("RGBA").load()
                    for y in range(image.height):
                        for x in range(image.width):
                            *rgb, alpha = pixels[x, y]
                            if alpha:
                                self.assertEqual(alpha, 255)
                                actual[top+y][left+x] = colors[bytes(rgb)]
                self.assertEqual(matrix, actual)
                totals = Counter(c for row in actual for c in row if c is not None)
                self.assertEqual(totals, {code: qty for code, _, qty in r["colors"]})
                self.assertEqual(sum(totals.values()), r["qty"])

    def test_rance_editions_share_a_series(self):
        for prefix, tag in [('rance6-', '兰斯6'), ('rance10-', '兰斯10')]:
            with self.subTest(edition=tag):
                records = [r for r in self.records if r['id'].startswith(prefix)]
                self.assertTrue(records)
                for record in records:
                    self.assertEqual(self.entries[record['id']]['series'], '兰斯')
                    self.assertEqual(record['series'], '兰斯')
                    self.assertIn(tag, record['tags'])
        for bundle in self.sets:
            if bundle['id'].startswith('rance'):
                self.assertTrue(bundle['title'].startswith('兰斯 · '))

    def test_notice_uses_the_current_agreement(self):
        agreement = (ROOT / "PATTERN-LICENSE.md").read_text(encoding="utf-8-sig")
        self.assertTrue(agreement.strip())
        self.assertEqual(published_terms((ROOT / "gallery/catalog.js").read_bytes()), agreement,
                         "Rebuild the gallery after editing PATTERN-LICENSE.md")

    def test_brand_and_favicons_match_the_published_mascot(self):
        mascot = next(r for r in self.records if r["id"] == icons.MASCOT)
        self.assertEqual(mascot["feedback"], "accepted")
        expected = Image.new("RGBA", (mascot["n"], mascot["n"]))
        with Image.open(io.BytesIO(base64.b64decode(mascot["thumb"].split(",")[1]))) as sprite:
            expected.paste(sprite, tuple(mascot["origin"]))

        svg = ElementTree.parse(ROOT / "gallery/brand.svg").getroot()
        reconstructed = Image.new("RGBA", expected.size)
        for path in svg.findall("{http://www.w3.org/2000/svg}path"):
            for run in re.finditer(r"M(\d+) (\d+)h(\d+)v1h-\d+Z", path.attrib["d"]):
                x, y, width = map(int, run.groups())
                reconstructed.paste(path.attrib["fill"], (x, y, x+width, y+1))
        self.assertEqual(expected.tobytes(), reconstructed.tobytes())
        with Image.open(ROOT / "gallery/workshop.ico") as ico:
            for n in icons.SIZES:
                actual = ico.ico.getimage((n,n)).convert("RGBA")
                self.assertEqual(actual.tobytes(), expected.resize((n,n), Image.Resampling.NEAREST).tobytes())

    def test_online_and_offline_are_identical(self):
        for r in self.records:
            with self.subTest(id=r["id"]):
                entry = self.entries[r["id"]]
                self.assertEqual(r["chart"], entry.get("print_chart", entry["chart"]))
                png = (ROOT / r["chart"]).read_bytes()
                self.assertEqual(Path(r["offline"]).stem, hashlib.sha256(png).hexdigest())
                script = (ROOT / r["offline"]).read_text("ascii")
                encoded = script.strip().removeprefix('document.currentScript.beadPNG="').removesuffix('";')
                self.assertEqual(base64.b64decode(encoded, validate=True), png)

    def test_released_sets_and_archives(self):
        parser = Dependencies()
        parser.feed((ROOT / "index.html").read_text(encoding="utf-8"))
        self.assertEqual(self.sets, gallery.public_sets(ROOT, self.records))
        for item in self.sets:
            with self.subTest(bundle=item["id"]), ZipFile(ROOT / item["zip"]) as z:
                contents = [z.read(name) for name in z.namelist()]
                checksums = {hashlib.sha256(content).digest() for content in contents}
                for key in item["members"]:
                    self.assertIn(hashlib.sha256((ROOT / self.entries[key]["chart"]).read_bytes()).digest(), checksums)
                self.assertIn(hashlib.sha256((ROOT / item["materials"]).read_bytes()).digest(), checksums)
        for records in [self.records, gallery.approved(self.records)]:
            with self.subTest(size=len(records)), TemporaryDirectory() as tmp:
                path = Path(tmp) / "studio.zip"
                gallery.package(ROOT, path, records)
                with ZipFile(path) as z:
                    files = set(z.namelist())
                    self.assertTrue(parser.files <= files, parser.files - files)
                    self.assertFalse(any(p.startswith(("work/", "private-inputs/")) for p in files))
                    catalog = z.read("gallery/catalog.js")
                    self.assertEqual(published_terms(catalog),
                                     z.read("PATTERN-LICENSE.md").decode("utf-8-sig").replace("\r\n", "\n"))
                    exported, sets = parse_catalog(catalog)
                    self.assertEqual(exported, records)
                    self.assertEqual(sets, gallery.public_sets(ROOT, records))
                    for item in sets:
                        self.assertIn(item["zip"], files)
                        self.assertIn(item["materials"], files)
                        self.assertTrue(set(item["members"]) <= {r["id"] for r in exported})


if __name__ == "__main__":
    unittest.main()
