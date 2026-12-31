"""Refresh the portable bead catalogue and optionally package its offline viewer."""
import argparse
import base64
from collections import Counter
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from PIL import Image

if __package__:
    from . import bead_credits as credits
    from . import bead_versions as versions
else:
    if str(Path(__file__).resolve().parent) not in sys.path:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
    import bead_credits as credits
    import bead_versions as versions

ROOT = Path(__file__).resolve().parents[3]
INTERFACE = ('index.html', 'gallery/app.js', 'gallery/style.css', 'gallery/workshop.ico',
             'gallery/events.js', 'gallery/winter.js', 'gallery/winter.css', 'gallery/winter-plays.js',
             'gallery/scenery.js', 'gallery/theater.js', 'gallery/board.js', 'gallery/drop.js',
             'gallery/brand.svg', 'gallery/mard-221.png', 'gallery/editions.js', 'gallery/compare.js',
             'gallery/editions.css', 'PATTERN-LICENSE.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md',
             'skills/bead-patterns/assets/palettes/LICENSE-HansBug.txt')
# Only these public releases may be included in distributable galleries.
SETS = {
    'cytus2-05': 'Cytus II · 第五期',
    'arcaea-03': 'Arcaea · 第三期',
    'cytus2-04': 'Cytus II · 第四期',
    'cytus2-03': 'Cytus II · 第三期',
    'wa2-02': '白色相簿 2 · 学园祭',
    'wa2-01': '白色相簿 2 · 峰城制服与初雪冬装',
    'cytus2-christmas-01': 'Cytus II · 圣诞特辑',
    'arcaea-christmas-01': 'Arcaea · 圣诞特辑',
    'cytus2-02': 'Cytus II · 第二期',
    'arcaea-02': 'Arcaea · 第二期',
    'cytus2-01': 'Cytus II · 第一期',
    'arcaea-01': 'Arcaea · 第一期',
    'rance10-04': '兰斯 · 第四期',
    'rance-magic-vi-x': '兰斯 · 玛吉珂双版本',
    'rance10-03': '兰斯 · 第三期',
    'rance10-02': '兰斯 · 第二期',
    'djmax-marine': 'DJMAX · Marine',
    'rance10-01': '兰斯 · 第一期',
    'djmax-die-in-original': 'DJMAX · DIE IN',
    'sewerslvt-40': 'Sewerslvt · Jvnko',
    'djmax-nightmare-v4': 'DJMAX · Nightmare',
    'kobaryo-v19': 'Kobaryo 换装',
}
SERIES = {
    'miku-kaiju-mv': '想成为怪兽',
    'doroc-jaken-mv': '邪剑',
    'kobaryo-chibi': 'Kobaryo 换装',
    'usao-joe-fight-portraits': '音乐人头像',
    'djmax-cursors': 'DJMAX 光标',
}
SERIES_FOR_STANDALONE = {
    'bouquet-cat-40': '小动物',
    'sleepy-animal-60': '小动物',
    'sausage-fattener-48': '音乐插件',
}

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

family = versions.family

def public_path(root, filename):
    path = (root / filename).resolve()
    rel = path.relative_to(root)
    if rel.parts[0] not in ('library', 'examples') or not path.is_file():
        raise ValueError(f'作品库文件不可用：{filename}')
    return path

def artwork(grid, preview_path):
    size = len(grid)
    with Image.open(preview_path) as source:
        native = source.convert('RGB').resize((size, size), Image.Resampling.NEAREST)
    swatches = {}
    counts = Counter()
    sprite = Image.new('RGBA', (size, size))
    pixels = sprite.load()
    for y, row in enumerate(grid):
        for x, code in enumerate(row):
            if code is None:
                continue
            rgb = native.getpixel((x, y))
            swatches.setdefault(code, '#%02x%02x%02x' % rgb)
            counts[code] += 1
            pixels[x, y] = rgb + (255,)
    bounds = sprite.getbbox()
    sprite = sprite.crop(bounds)
    data = BytesIO()
    sprite.save(data, format='PNG', optimize=True)
    def order(item):
        code, qty = item
        parts = re.fullmatch(r'([A-Za-z]+)(\d+)', code)
        return -qty, parts[1] if parts else code, int(parts[2]) if parts else 0
    colors = [[code, swatches[code], qty] for code, qty in sorted(counts.items(), key=order)]
    # The viewer needs the original (left, top) to put the sprite back on its board.
    return 'data:image/png;base64,' + base64.b64encode(data.getvalue()).decode('ascii'), colors, sprite.size, bounds[:2]

def verify_credits(entry, pattern, chart, preview):
    fields = credits.required(pattern)
    if entry['id'] != pattern['id'] or any(entry.get(k) != v for k, v in fields.items()):
        raise ValueError(f'索引和矩阵的作品 ID 或署名不一致：{entry["id"]}')
    if credits.matrix_hash(pattern) != entry['matrix_sha256']:
        raise ValueError(f'索引与色号矩阵不一致：{entry["id"]}')
    with Image.open(chart) as sheet:
        credits.check_chart(sheet, pattern, entry['matrix_sha256'])
    with Image.open(preview) as thumb:
        credits.check_preview(thumb, pattern, entry['matrix_sha256'])
    # A legacy sheet may have a later catalogue-only source note.
    printed = credits.source_fields(pattern)
    if printed or any(key in entry for key in credits.SOURCE_FIELDS):
        public = credits.source_fields(entry)
        if printed and printed != public:
            raise ValueError(f'索引与图纸的素材来源不一致：{entry["id"]}')
        fields.update(public)
    return fields

def collect(root):
    root = Path(root).resolve()
    library = read_json(root / 'library/index.json')
    entries = library['patterns']
    collection_names = {p.parent.name: read_json(p).get('title', '')
                        for p in (root / 'library/collections').glob('*/collection.json')}
    latest = {}
    seen = set()
    ids = set()
    records = []
    for order, entry in enumerate(entries):
        if not versions.public_entry(entry):
            continue
        pid = entry['id']
        pattern = read_json(public_path(root, entry['pattern']))
        if versions.withdrawn(pattern):
            continue
        versions.validate(pattern, public=True)
        if versions.fields(entry) != versions.fields(pattern):
            raise ValueError(f'索引与图纸的版本说明不一致：{pid}')
        current_family = entry['work_id']
        key = versions.key(entry)
        edition_id = (current_family,'legacy-'+str(entry['design_revision']) if entry.get('legacy') else entry['version'])
        if pid in ids or edition_id in seen:
            raise ValueError(f'作品 ID 或同一作品的版本号重复：{pid}')
        seen.add(edition_id)
        ids.add(pid)
        coll = entry.get('collection') or pattern.get('collection', '')
        series = entry.get("series") or SERIES.get(family(coll)) or SERIES_FOR_STANDALONE.get(current_family)
        if not series:
            series = re.sub(r'\s*·\s*第[^·]+版$', '', collection_names.get(coll, '')) or '独立作品'
        chart = public_path(root, entry.get('print_chart', entry['chart']))
        if entry.get('print_chart'):
            with Image.open(chart) as sheet:
                if (sheet.info.get('matrix_sha256') != entry.get('matrix_sha256') or
                        sheet.info.get('pattern_id') != pid or sheet.info.get('draft') != 'false' or
                        sheet.info.get('sheet_style') != entry.get('print_style')):
                    raise ValueError(f'新版图纸与作品矩阵或版式不符：{pid}')
        if chart.suffix.lower() != '.png':
            raise ValueError(f'图纸须为 PNG：{pid}')
        preview = public_path(root, entry.get('print_preview', entry['preview']))
        fields = verify_credits(entry, pattern, chart, preview)
        thumbnail, colors, sprite_size, origin = artwork(pattern['grid'], preview)
        if sum(c[2] for c in colors) != entry['total_beads'] or len(colors) != entry['colors_used']:
            raise ValueError(f'图纸与索引用豆数量不一致：{pid}')
        title = re.sub(r'^《[^》]+》\s*·\s*', '', entry['title'])
        title = re.sub(r'\s*·\s*第[一二三四五六七八九十百0-9]+版$', '', title)
        # The card, detail view and download filename already include the grid size.
        title = re.sub(rf'\s+{entry["n"]}\s*格$', '', title)
        date = entry.get('accepted_local_date') or entry.get('saved_local_date') or entry['released_on']
        if entry.get('previous_id') or entry.get('legacy'):
            date = entry['released_on']
        feedback = 'example' if entry.get('example') else entry.get('feedback', 'unreviewed')
        status = entry.get('production_status') or pattern.get('production_status')
        eligible = not entry.get('legacy') and status not in ('superseded','history-only','withdrawn') and not entry.get('superseded_by')
        if eligible:
            latest[current_family] = max(key, latest.get(current_family, ()))
        tags = entry.get('tags') or []
        records.append(dict(id=pid, title=title, series=series, **fields, n=entry['n'], qty=entry['total_beads'],
                            colors=colors, tags=tags, **versions.fields(entry), date=date, feedback=feedback,
                            matrix_sha256=entry['matrix_sha256'],
                            current=eligible, thumb=thumbnail, width=sprite_size[0], height=sprite_size[1],
                            origin=origin, chart=chart.relative_to(root).as_posix(), order=order))
        if entry.get('approved_fallback'):
            records[-1]['approved_fallback'] = entry['approved_fallback']
        if status == 'published' and feedback == 'unreviewed':
            records[-1]['published'] = True
    for record in records:
        record['current'] = record['current'] and versions.key(record) == latest[record['work_id']]
    return records

def replace_if_different(dest, data):
    if dest.exists() and dest.read_bytes() == data:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
        pending = Path(tmp.name)
        tmp.write(data)
    try:
        pending.replace(dest)
    finally:
        pending.unlink(missing_ok=True)

def public_sets(root, records):
    """Match each set to the exact public charts it ships, in ZIP order."""
    root = Path(root).resolve()
    charts = {Path(r['offline']).stem: r['id'] for r in records if r['current'] and r['feedback'] == 'accepted'}
    result = []
    for key, title in SETS.items():
        folder = Path('library', 'sets', key)
        bundle, materials = folder / (key + '.zip'), folder / 'materials.png'
        if not (root / bundle).is_file() or not (root / materials).is_file():
            continue
        chart_ids = []
        with ZipFile(public_path(root, bundle)) as z:
            for name in z.namelist():
                if not name.lower().endswith('.png'):
                    continue
                content = z.read(name)
                with Image.open(BytesIO(content)) as image:
                    pid = image.info.get('pattern_id')
                if pid:
                    chart_ids.append(charts.get(hashlib.sha256(content).hexdigest()))
        if chart_ids and all(chart_ids):
            public_path(root, materials)
            result.append(dict(id=key, title=title, members=chart_ids, zip=bundle.as_posix(),
                               materials=materials.as_posix(), bytes=(root / bundle).stat().st_size))
    return result

def catalog_bytes(records, sets, *, portable=False, root=ROOT):
    source = '// Generated from library/index.json by build_gallery.py.\n'
    if portable:
        source += 'window.BEAD_PORTABLE = true;\n'
    agreement = root / 'PATTERN-LICENSE.md'
    terms = agreement.read_text(encoding='utf-8-sig') if agreement.is_file() else ''
    for key, data in [('BEAD_CATALOG', records), ('BEAD_SETS', sets), ('BEAD_TERMS', terms)]:
        source += f'window.{key} = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
    return source.encode('utf-8')

def approved(records):
    by_id = {r['id']: r for r in records}
    selected = []
    for r in records:
        if not r['current']:
            continue
        if r['feedback'] == 'accepted':
            selected.append(r)
        elif r.get('approved_fallback'):
            prior = by_id.get(r['approved_fallback'])
            if (not prior or prior['feedback'] != 'accepted' or prior['work_id'] != r['work_id']
                    or versions.key(prior) >= versions.key(r)):
                raise ValueError(f'找不到该款已确认的保留版本：{r["id"]}')
            selected.append(dict(prior, current=True))
    return selected

def refresh_saved(work):
    """Write only the locally saved pieces. Keep paths, thumbnails and PNGs under work/."""
    work = work.resolve()
    catalog = work / 'library/saved.js'
    entries = read_json(work / 'library/index.json')['patterns']
    records = []
    for order, entry in enumerate(entries):
        if (entry.get('feedback') != 'saved' or entry.get('gallery_visibility') == 'archive-only'
                or entry.get('superseded_by') or entry.get('production_status') in ('superseded', 'history-only')):
            continue
        paths = [(work / entry[k]).resolve() for k in ('pattern', 'preview', 'chart')]
        if not all(p.is_file() and p.is_relative_to(work) for p in paths):
            raise ValueError(f'暂存作品路径不可用：{entry["id"]}')
        source, preview, chart = paths
        pattern = read_json(source)
        fields = verify_credits(entry, pattern, chart, preview)
        image, colors, (width, height), origin = artwork(pattern['grid'], preview)
        if sum(c[2] for c in colors) != entry['total_beads'] or len(colors) != entry['colors_used']:
            raise ValueError(f'暂存作品用量与索引不符：{entry["id"]}')
        png = chart.read_bytes()
        offline = catalog.parent / 'png' / (hashlib.sha256(png).hexdigest() + '.js')
        replace_if_different(offline, b'document.currentScript.beadPNG="' + base64.b64encode(png) + b'";\n')
        records.append(dict(id=entry['id'], title=entry['title'], **fields, series=entry.get('series') or '独立作品',
                            tags=entry.get('tags', []), n=entry['n'], **versions.fields(pattern),
                            matrix_sha256=entry['matrix_sha256'],
                            date=entry.get('saved_local_date', ''), order=order, feedback='saved', current=True,
                            thumb=image, width=width, height=height, origin=origin, qty=entry['total_beads'], colors=colors,
                            chart=chart.relative_to(work.parent).as_posix(), offline=offline.relative_to(work.parent).as_posix()))
    if records or catalog.exists():
        data = json.dumps(records, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        replace_if_different(catalog, b'document.currentScript.beadSaved=' + data + b';\n')
    return records

def refresh(root):
    root = root.resolve()
    records = collect(root)
    for r in records:
        # A file: page cannot fetch the adjacent PNG in common browsers. A local
        # classic script can provide those same bytes on the first download.
        png = (root / r['chart']).read_bytes()
        if not png.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'资源没有 PNG 文件头：{r["id"]}')
        r['offline'] = 'gallery/png/' + hashlib.sha256(png).hexdigest() + '.js'
        script = b'document.currentScript.beadPNG="' + base64.b64encode(png) + b'";\n'
        replace_if_different(root / r['offline'], script)
    # Publish the catalogue after every shard it refers to is available.
    replace_if_different(root / 'gallery/catalog.js', catalog_bytes(records, public_sets(root, records), root=root))
    return records

def package(root, archive, records):
    archive.parent.mkdir(parents=True, exist_ok=True)
    catalog = 'gallery/catalog.js'
    sets = public_sets(root, records)
    names = [*INTERFACE, catalog, *(r['chart'] for r in records), *dict.fromkeys(r['offline'] for r in records),
             *(item[key] for item in sets for key in ('zip', 'materials'))]
    if len(set(names)) != len(names):
        raise ValueError('发现重复的图纸路径。')
    with NamedTemporaryFile(dir=archive.parent, delete=False, suffix='.tmp') as tmp:
        pending = Path(tmp.name)
    try:
        expected = {}
        with ZipFile(pending, 'w', ZIP_DEFLATED) as z:
            for name in names:
                data = catalog_bytes(records, sets, portable=True, root=root) if name == catalog else (root / name).read_bytes()
                expected[name] = hashlib.sha256(data).digest()
                info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, data)
        with ZipFile(pending) as z:
            assert z.testzip() is None and set(z.namelist()) == set(names)
            assert all(hashlib.sha256(z.read(name)).digest() == digest for name, digest in expected.items())
        pending.replace(archive)
    finally:
        pending.unlink(missing_ok=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--archive', type=Path)
    parser.add_argument('--approved-archive', type=Path, help='仅导出已确认作品，含新稿待确认期间明确保留的旧版。')
    args = parser.parse_args()
    root = args.root.resolve()
    if root.name == 'work' and (root.parent / 'gallery/app.js').is_file():
        if args.archive or args.approved_archive:
            parser.error('暂存目录仅供本地查看。请从主作品库导出公开包。')
        print(f'{len(refresh_saved(root))} locally saved patterns.')
        return
    records = refresh(root)
    if args.archive:
        package(root, args.archive.resolve(), records)
    if args.approved_archive:
        selected = approved(records)
        package(root, args.approved_archive.resolve(), selected)
        print(f'{len(selected)} approved patterns in the separate export.')
    print(f'{sum(r["current"] for r in records)} current patterns, {len(records)} versions.')

if __name__ == '__main__':
    main()
