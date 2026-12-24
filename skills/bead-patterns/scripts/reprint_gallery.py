"""Reprint a catalogue with the current sheet style while keeping original editions."""
import argparse
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from PIL import Image

import bead


def current(path, pattern, counts):
    if not path.is_file():
        return False
    with Image.open(path) as im:
        try:
            bead.credits.check_chart(im, pattern, bead.matrix_hash(pattern))
        except ValueError:
            return False
        return (im.info.get('sheet_style') == bead.TEMPLATE['sheet_style'] and
                im.info.get('pattern_id') == pattern['id'] and
                im.info.get('draft') == 'false' and
                im.info.get('matrix_sha256') == bead.matrix_hash(pattern) and
                json.loads(im.info.get('legend_codes', '[]')) == bead.legend_codes(counts))


def reprint(root):
    root = Path(root).resolve()
    path = root / 'library/index.json'
    index = bead.read_json(path)
    palette = bead.load_palette()
    style = bead.TEMPLATE['sheet_style']
    changed = 0
    for entry in index['patterns']:
        pid = entry['id']
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', pid):
            raise ValueError(f'无效的作品 ID {pid}')
        pp = (root / entry['pattern']).resolve()
        original = (root / entry['chart']).resolve()
        if not all(p.is_relative_to(root) for p in (pp, original)):
            raise ValueError(f'作品路径超出仓库 {pid}')
        p = bead.read_json(pp)
        entry.update(bead.credits.required(p))
        report = bead.validate_pattern(p, palette, pp)
        # A pre-margin edition must keep its original chart and coordinates.
        # Changing the canvas requires a separate revision, never an in-place reprint.
        edge_only = {e['rule'] for e in report['errors']} == {'GRID-02'}
        if ((not report['passed'] and not edge_only) or p['id'] != pid or report['matrix_sha256'] != entry['matrix_sha256']
                or report['total_beads'] != entry['total_beads'] or report['colors_used'] != entry['colors_used']):
            raise ValueError(f'索引与矩阵不一致 {pid}')
        if edge_only:
            if not original.is_file():
                raise ValueError(f'旧版图纸缺失 {pid}')
            print(f'{pid} 沿用已存档的顶格图纸。调整画布请另存新版。')
            continue
        # Old preview files may predate the credit fields. Keep their original
        # scale and files, even when only the chart attribution has changed.
        preview = (root / entry['preview']).resolve()
        if not preview.is_relative_to(root):
            raise ValueError(f'预览路径超出仓库 {pid}')
        with Image.open(preview) as im:
            if (im.info.get('matrix_sha256') != entry['matrix_sha256'] or
                    im.width != im.height or im.width % p['n']):
                raise ValueError(f'预览与矩阵不一致 {pid}')
            try:
                bead.credits.check_preview(im, p, entry['matrix_sha256'])
                entry.pop('print_preview', None)
            except ValueError:
                target = root / 'library/prints' / style / (pid + '-preview.png')
                bead.render_preview(p, palette, target, scale=im.width // p['n'])
                entry['print_preview'] = target.relative_to(root).as_posix()
        if current(original, p, report['counts']):
            entry.pop('print_chart', None)
            entry.pop('print_style', None)
            continue
        out = root / 'library/prints' / style / (pid + '.png')
        if not current(out, p, report['counts']):
            out.parent.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=out.parent, suffix='.png', delete=False) as t:
                pending = Path(t.name)
            try:
                bead.render_chart(p, palette, pending, pattern_path=pp)
                if not current(pending, p, report['counts']):
                    raise ValueError(f'重印图纸校验失败 {pid}')
                pending.replace(out)
                changed += 1
            finally:
                pending.unlink(missing_ok=True)
        entry.update(print_chart=out.relative_to(root).as_posix(), print_style=style)
    bead.write_json(path, index)
    return changed


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[3])
    print(f'{reprint(parser.parse_args().root)} sheets reprinted.')
