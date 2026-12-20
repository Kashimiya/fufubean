"""Compile the masthead, browser and shortcut icons from one published matrix."""
from collections import defaultdict
from html import escape
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
# Rotate the mascot by changing this ID and running this script again.
MASCOT = "kobaryo-32-sailor-outline-glasses-v19"
SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)


def read_asset(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def build(root=ROOT):
    entries = read_asset(root / "library/index.json")["patterns"]
    entry = next(r for r in entries if r["id"] == MASCOT and r["feedback"] == "accepted")
    pattern = read_asset(root / entry["pattern"])
    palette = read_asset(root / "skills/bead-patterns/assets/palettes/mard-221.v1.json")
    colors = {p["code"]: p["hex"] for p in palette["colors"]}
    n = pattern["n"]
    runs = defaultdict(list)
    bitmap = Image.new("RGBA", (n, n))
    for y, row in enumerate(pattern["grid"]):
        x = 0
        while x < n:
            code = row[x]
            start = x
            while x < n and row[x] == code:
                x += 1
            if code is not None:
                dx = x - start
                runs[code].append(f"M{start} {y}h{dx}v1h-{dx}Z")
                bitmap.paste(colors[code], (start, y, x, y + 1))

    markup = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges">',
              f'  <title>{escape(entry["title"])}</title>']
    for code, paths in runs.items():
        markup.append(f'  <path fill="{colors[code]}" d="{"".join(paths)}"/>')
    markup.append("</svg>")
    (root / "gallery/brand.svg").write_bytes(("\n".join(markup) + "\n").encode("utf-8"))

    frames = [bitmap.resize((s, s), Image.Resampling.NEAREST) for s in SIZES]
    dest = root / "gallery/workshop.ico"
    frames[-1].save(dest, format="ICO", sizes=[im.size for im in frames], append_images=frames[:-1])
    with Image.open(dest) as ico:
        assert ico.ico.sizes() == {im.size for im in frames}
        for im in frames:
            assert ico.ico.getimage(im.size).convert("RGBA").tobytes() == im.tobytes()


if __name__ == "__main__":
    build()
