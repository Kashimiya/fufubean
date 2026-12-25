#!/usr/bin/env python3
"""Deterministic bead matrices, perceptual colour matching and legible PNG charts."""
from __future__ import annotations

import argparse
from collections import Counter, deque
from datetime import datetime
import hashlib
import json
import math
import os
from pathlib import Path
import re
import runpy
import sys
import warnings

import numpy as np
from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

SKILL = Path(__file__).resolve().parents[1]
if __package__:
    from . import bead_credits as credits
    from . import bead_versions as versions
else:
    # Also support use through runpy and the installed Skill's directory link.
    if str(SKILL / 'scripts') not in sys.path:
        sys.path.insert(0, str(SKILL / 'scripts'))
    import bead_credits as credits
    import bead_versions as versions

DEFAULT_PALETTE = SKILL / 'assets/palettes/mard-221.v1.json'
MARD_MATERIALS = json.loads((SKILL / 'assets/mard-materials.json').read_text('utf-8'))
TEMPLATE = json.loads((SKILL / 'assets/template.json').read_text('utf-8'))
RULES = json.loads((SKILL / 'assets/rules.json').read_text('utf-8'))
MARGIN_RULE = next(r for r in RULES['rules'] if r['id'] == 'GRID-02')
CENTER_RULE = next(r for r in RULES['rules'] if r['id'] == 'GRID-03')
SCHEMA = 'bead-pattern/v1'
NEIGHBORS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def read_json(path):
    return json.loads(Path(path).read_text('utf-8-sig'))


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if (path.parts[-2:] == ('library', 'index.json') and isinstance(value, dict)
            and value.get('schema') == 'bead-library/v1'):
        root = path.resolve().parents[1]
        local = root.name == 'work' and (root.parent / 'gallery/app.js').is_file()
        if local or ((root / 'gallery/app.js').is_file() and (root / 'index.html').is_file()):
            try:
                # Use this skill's own builder even when the library is elsewhere.
                action = 'refresh_saved' if local else 'refresh'
                refresh = runpy.run_path(str(SKILL / 'scripts/build_gallery.py'))[action]
                refresh(root)
            except Exception as exc:
                warnings.warn(f'作品索引已保存，作品页未刷新（{exc}）。可用 build_gallery.py --root "{root}" 重试。',
                              RuntimeWarning, stacklevel=2)


def rgb(hex_value):
    if not isinstance(hex_value, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', hex_value):
        raise ValueError(f'非法 HEX 色值：{hex_value!r}')
    return tuple(int(hex_value[i:i+2], 16) for i in (1, 3, 5))


def load_palette(path=DEFAULT_PALETTE, overrides=None):
    data = read_json(path)
    if data.get('schema') != 'bead-palette/v1' or not data.get('id') or not data.get('version'):
        raise ValueError('色板必须具有 schema、id、version。')
    colors = data.get('colors', [])
    codes = [c['code'] for c in colors]
    if not colors or len(codes) != len(set(codes)) or len(colors) != data.get('count'):
        raise ValueError('色板数量或唯一色号不一致。')
    for c in colors:
        if not isinstance(c['code'], str) or not c['code']:
            raise ValueError('色号必须为非空字符串。')
        if list(rgb(c['hex'])) != c['rgb']:
            raise ValueError(f"{c['code']} 的 HEX 与 RGB 不一致。")
    data['key'] = {'id': data['id'], 'version': data['version']}
    # Keep the pinned codebook and matrix identities intact. Display estimates
    # and physical properties are independently versioned, before user swatches.
    if data['key'] == MARD_MATERIALS['base']:
        data['display_profile'] = MARD_MATERIALS['id']
        for color in colors:
            hint = MARD_MATERIALS['chips'].get(color['code'], {})
            if 'display' in hint:
                color['reference_hex'] = color['hex']
                color.update(hex=hint['display'], rgb=list(rgb(hint['display'])))
            for key in ('material','meaning','use'):
                if key in hint:
                    color[key] = hint[key]
    if overrides:
        patch = read_json(overrides)
        if (patch.get('schema') != 'bead-palette-overrides/v1'
                or patch.get('base_id') != data['id']
                or patch.get('base_version') != data['version']
                or not patch.get('version') or not patch.get('source')):
            raise ValueError('覆盖色板的基础版本、来源或版本不完整。')
        lookup = {c['code']: c for c in colors}
        for code, hex_value in patch.get('colors', {}).items():
            if code not in lookup:
                raise ValueError(f'覆盖文件不能添加未知色号：{code}')
            lookup[code].update(hex=hex_value.upper(), rgb=list(rgb(hex_value)))
        data['key']['overrides_version'] = patch['version']
        data['key']['overrides_sha256'] = hashlib.sha256(Path(overrides).read_bytes()).hexdigest()
    data['lookup'] = {c['code']: c for c in colors}
    return data


def oklab(values):
    """sRGB -> OKLab; accepts an arbitrary leading shape ending in RGB."""
    values = np.asarray(values, dtype=np.float64) / 255.0
    linear = np.where(values <= .04045, values / 12.92, ((values + .055) / 1.055) ** 2.4)
    lms = linear @ np.array([
        [.4122214708, .2119034982, .0883024619],
        [.5363325363, .6806995451, .2817188376],
        [.0514459929, .1073969566, .6299787005],
    ])
    return np.cbrt(lms) @ np.array([
        [.2104542553, 1.9779984951, .0259040371],
        [.7936177850, -2.4285922050, .7827717662],
        [-.0040720468, .4505937099, -.8086757660],
    ])


def nearest(points, centers):
    # Bounded batches keep large images from allocating an n*n*221 tensor.
    result = np.empty(len(points), dtype=int)
    for start in range(0, len(points), 4096):
        distances = ((points[start:start+4096, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
        result[start:start+4096] = distances.argmin(axis=1)
    return result


def match_colors(pixels, palette, max_colors=12, allowed=None):
    """Deterministic weighted palette-constrained k-means; no dithering."""
    if not isinstance(max_colors, int) or not 1 <= max_colors <= palette['count']:
        raise ValueError('颜色上限须在1至色板总数之间。')
    candidates = [c for c in palette['colors'] if c.get('material') != 'clear']
    if allowed is not None:
        if not allowed or len(set(allowed)) != len(allowed) or any(c not in palette['lookup'] for c in allowed):
            raise ValueError('允许色号列表为空、重复或含未知色号。')
        candidates = [palette['lookup'][c] for c in allowed if palette['lookup'][c].get('material') != 'clear']
    if not candidates:
        raise ValueError('普通 RGB 无法确定透明材质。请保留不透明候选色，再手动标出需要实际放透明豆的位置。')
    if len(pixels) == 0:
        return [], []
    labs = oklab(pixels)
    candidate_labs = oklab([c['rgb'] for c in candidates])
    full = nearest(labs, candidate_labs)
    used, counts = np.unique(full, return_counts=True)
    if len(used) <= max_colors:
        return [candidates[i]['code'] for i in full], [candidates[i]['code'] for i in used]
    # Seed frequent colours, then preserve meaningful contrast with weighted farthest choice.
    chosen = [int(used[counts.argmax()])]
    for _ in range(min(max_colors, len(used)) - 1):
        dist = ((candidate_labs[used, None, :] - candidate_labs[chosen][None, :, :]) ** 2).sum(axis=2).min(axis=1)
        score = dist * np.sqrt(counts)
        chosen.append(int(used[score.argmax()]))
    for _ in range(12):
        assignments = nearest(labs, candidate_labs[chosen])
        updated = []
        for k, old_index in enumerate(chosen):
            cluster = labs[assignments == k]
            if len(cluster) == 0:
                selected = old_index
            else:
                mean = cluster.mean(axis=0)
                options = np.argsort(((candidate_labs - mean) ** 2).sum(axis=1), kind='stable')
                selected = next(int(i) for i in options if int(i) not in updated)
            if selected in updated:
                selected = next(i for i in chosen if i not in updated)
            updated.append(selected)
        if updated == chosen:
            break
        chosen = updated
    assignments = nearest(labs, candidate_labs[chosen])
    codes = [candidates[chosen[i]]['code'] for i in assignments]
    return codes, sorted(set(codes), key=code_sort)


def code_sort(code):
    match = re.fullmatch(r'([A-Za-z]+)(\d+)', code)
    return (match.group(1), int(match.group(2))) if match else (code, 0)


def legend_codes(counts):
    return sorted(counts, key=lambda code: (-counts[code], code_sort(code)))


def grid_widths(cell):
    def odd(px):
        return max(3, 2 * round((px * cell / TEMPLATE['cell_px'] - 1) / 2) + 1)
    core = odd(TEMPLATE['major_line_px'])
    return core, max(core + 2, odd(TEMPLATE['major_halo_px']))


def draw_counting_grid(draw, gx, gy, n, cell):
    endx, endy = gx+n*cell, gy+n*cell
    step = TEMPLATE['major_interval']
    major = [i for i in range(n+1) if i % step == 0 or i == n]
    def axes(indices, ink, width):
        for i in indices:
            x, y = gx+i*cell, gy+i*cell
            draw.line((x,gy,x,endy), fill=ink, width=width)
            draw.line((gx,y,endx,y), fill=ink, width=width)
    axes((i for i in range(1,n) if i % step), TEMPLATE['grid_minor'], TEMPLATE['minor_line_px'])
    core, halo = grid_widths(cell)
    axes(major, TEMPLATE['grid_major_halo'], halo)
    axes(major, TEMPLATE['grid_major'], core)
    if TEMPLATE['outer_line_px'] != TEMPLATE['major_line_px']:
        outer = max(3, 2 * round((TEMPLATE['outer_line_px'] * cell / TEMPLATE['cell_px'] - 1) / 2) + 1)
        axes([0,n], TEMPLATE['grid_major_halo'], outer + halo - core)
        axes([0,n], TEMPLATE['grid_major'], outer)
    # Short ticks bring interior divisions into the margins. Coordinates remain at cell centres.
    for i in major[1:-1]:
        x, y = gx+i*cell, gy+i*cell
        for line in ((x,gy-10,x,gy), (x,endy,x,endy+10), (gx-10,y,gx,y), (endx,y,endx+10,y)):
            draw.line(line, fill=TEMPLATE['grid_major'], width=3)


def new_pattern(n, palette, title='拼豆图纸', identifier='pattern', max_colors=12, outline='none'):
    return {'schema': SCHEMA, 'id': identifier, 'title': title, 'n': n,
            'palette': dict(palette['key']), 'max_colors': max_colors,
            'outline': outline, 'piece_mode': 'single',
            'grid': [[None] * n for _ in range(n)]}


def component_sets(grid, *, empty=False):
    """Four-neighbour components of beads, or of blank cells when empty=True."""
    n = len(grid)
    remaining = {(r, c) for r in range(n) for c in range(n) if (grid[r][c] is None) == empty}
    components = []
    while remaining:
        start = remaining.pop()
        queue = [start]
        found = {start}
        while queue:
            r, c = queue.pop()
            for dr, dc in NEIGHBORS:
                p = r+dr, c+dc
                if p in remaining:
                    remaining.remove(p)
                    found.add(p)
                    queue.append(p)
        components.append(found)
    return sorted(components, key=lambda comp: (-len(comp), min(comp)))


def enclosed_gaps(grid):
    """Blank regions with no orthogonal route to the exterior, in chart coordinates."""
    last = len(grid) - 1
    return [{'size': len(region), 'cells': [[r+1, c+1] for r, c in sorted(region)]}
            for region in component_sets(grid, empty=True)
            if all(0 < r < last and 0 < c < last for r, c in region)]


def articulation_points(grid):
    """Iterative Tarjan articulation points on occupied four-neighbour cells."""
    nodes = {(r, c) for r, row in enumerate(grid) for c, code in enumerate(row) if code is not None}
    discovery, low, parent, children = {}, {}, {}, Counter()
    cuts = set()
    clock = 0
    def neighbors(p):
        return (q for dr, dc in NEIGHBORS if (q := (p[0]+dr, p[1]+dc)) in nodes)
    for root in sorted(nodes):
        if root in discovery:
            continue
        discovery[root] = low[root] = clock
        clock += 1
        stack = [(root, iter(neighbors(root)))]
        while stack:
            current, iterator = stack[-1]
            nxt = next(iterator, None)
            if nxt is not None:
                if nxt not in discovery:
                    parent[nxt] = current
                    children[current] += 1
                    discovery[nxt] = low[nxt] = clock
                    clock += 1
                    stack.append((nxt, iter(neighbors(nxt))))
                elif parent.get(current) != nxt:
                    low[current] = min(low[current], discovery[nxt])
            else:
                stack.pop()
                if current in parent:
                    p = parent[current]
                    low[p] = min(low[p], low[current])
                    if p in parent and low[current] >= discovery[p]:
                        cuts.add(p)
                elif children[current] > 1:
                    cuts.add(current)
    return sorted(cuts)


def matrix_hash(pattern):
    return credits.matrix_hash(pattern)


def grid_bounds(grid):
    """Measure every occupied cell, including outlines, white and clear beads."""
    n = len(grid)
    left = top = n
    right = bottom = -1
    for y, row in enumerate(grid):
        for x, code in enumerate(row):
            if code is not None:
                left, top = min(left, x), min(top, y)
                right, bottom = max(right, x), max(bottom, y)
    if right < 0:
        return None
    margins = dict(left=left, right=n-1-right, top=top, bottom=n-1-bottom)
    return dict(width=right-left+1, height=bottom-top+1, margins=margins)


def center_grid(grid, size):
    """Translate a square matrix intact. Only the exterior blank margins may change."""
    if type(size) is not int or not 1 <= size <= 300:
        raise ValueError('画布格数须为 1 至 300 的整数。')
    if not grid or any(len(row) != len(grid) for row in grid):
        raise ValueError('原图须为非空正方形矩阵。')
    bounds = grid_bounds(grid)
    if not bounds:
        raise ValueError('原图没有实放豆，无法居中。')
    w, h = bounds['width'], bounds['height']
    minimum = max(w, h) + 2*MARGIN_RULE['min_margin']
    if size < minimum:
        raise ValueError(f'图案占 {w}×{h} 格。四边留空至少需要 {minimum}×{minimum} 格画布，不能裁切或缩放原图。')
    x, y = bounds['margins']['left'], bounds['margins']['top']
    left, top = (size-w)//2, (size-h)//2
    result = [[None]*size for _ in range(size)]
    for i in range(h):
        result[top+i][left:left+w] = grid[y+i][x:x+w]
    return result


def reframe_pattern(source, size, identifier, reference_path):
    """Start a local layout revision, preserving the original work and attribution."""
    if not identifier.strip() or identifier == source['id']:
        raise ValueError('换画布须使用新的作品版本 ID。')
    if source.get('n') != len(source['grid']):
        raise ValueError('原标注尺寸与矩阵不符。')
    result = dict(source)
    for field in versions.FIELDS:
        if field != 'pattern_license':
            result.pop(field, None)
    result.update(id=identifier, n=size, grid=center_grid(source['grid'], size),
                  work_id=source.get('work_id') or versions.family(source['id']),
                  layout_contract={'reference_pattern': Path(reference_path).as_posix(),
                                   'center_reference': True, 'editable_regions': [],
                                   'lock_outside_colors': True})
    if 'tags' in source:
        result['tags'] = [f'{size}格' if t == f"{source['n']}格" else t for t in source['tags']]
    result['brief'] = dict(source.get('brief', {}), size=size, parent_id=source['id'])
    return result


def compare_layout(pattern, reference, contract):
    n = pattern['n']
    original_n = reference.get('n')
    ref = reference.get('grid')
    if not isinstance(ref, list) or len(ref) != original_n or any(not isinstance(row, list) or len(row) != original_n for row in ref):
        raise ValueError('参考矩阵不是有效的 n×n 网格。')
    if contract.get('center_reference') is True:
        if reference.get('palette') != pattern.get('palette'):
            raise ValueError('仅调整画布时必须沿用原色板。')
        ref = center_grid(ref, n)
    elif original_n != n:
        return {'passed': False, 'error': '参考画布尺寸不同。', 'changed_outside_regions': []}
    allowed = set()
    for box in contract.get('editable_regions', []):
        if len(box) != 4 or any(type(x) is not int for x in box):
            raise ValueError('可改区格式为从1开始的 [列,行,宽,高] 整数。')
        x, y, w, h = box
        if x < 1 or y < 1 or w < 1 or h < 1 or x+w-1 > n or y+h-1 > n:
            raise ValueError('参考可改区超出画布。')
        allowed.update((r, c) for r in range(y-1, y+h-1) for c in range(x-1, x+w-1))
    lock_colors = contract.get('lock_outside_colors', False)
    if type(lock_colors) is not bool:
        raise ValueError('lock_outside_colors 须为布尔值。')
    changed = []
    for r, row in enumerate(pattern['grid']):
        for c, value in enumerate(row):
            previous = ref[r][c]
            if (r, c) not in allowed and value != previous and (lock_colors or value is None or previous is None):
                changed.append([r+1, c+1])
    locks = []
    for lock in contract.get('locked_cells', []):
        if len(lock) != 2 or any(type(x) is not int for x in lock):
            raise ValueError('锁定格格式为从1开始的 [行,列] 整数。')
        r, c = lock
        if not 1 <= r <= n or not 1 <= c <= n:
            raise ValueError('锁定格超出画布。')
        if pattern['grid'][r-1][c-1] != ref[r-1][c-1]:
            locks.append([r, c])
    return {'passed': not changed and not locks, 'changed_outside_regions': changed, 'changed_locked_cells': locks}


def validate_pattern(pattern, palette, pattern_path=None, allow_empty=False):
    errors, warnings = [], []
    report = {'schema': 'bead-validation/v1', 'passed': False, 'errors': errors, 'warnings': warnings,
              'manual_checks': ['表情、五官配色、轮廓及参考动作', '描边风格与少配色效果', 'PNG原分辨率文字、格线和页底', '细桥和实物色卡',
                                'FUSE-01 核对烫后要保留的空隙与色块分界。回录实物时区分补豆和烫宽的边缘']}
    def error(rule, message):
        errors.append({'rule': rule, 'message': message})
    def warning(rule, message, **details):
        warnings.append({'rule': rule, 'message': message, **details})
    if pattern.get('schema') != SCHEMA:
        error('GRID-01', '不支持的矩阵格式。')
    if not allow_empty:
        try:
            report.update(credits.required(pattern))
        except ValueError as exc:
            warning('CREDIT-01', str(exc) + ' 定稿导出和入库前须补全。')
        try:
            source=credits.source_fields(pattern)
            report.update(source)
            if source.get('source_kind')=='adapted' and not source.get('source_credit'):
                warning('SOURCE-01','保留原作动作或构图的改编建议标注素材来源。')
        except ValueError as exc:
            error('SOURCE-01',str(exc))
    n = pattern.get('n')
    grid = pattern.get('grid')
    if type(n) is not int or not 1 <= n <= 300:
        error('GRID-01', 'n必须是1至300的整数。')
        return report
    if not isinstance(grid, list) or len(grid) != n or any(not isinstance(row, list) or len(row) != n for row in grid):
        error('GRID-01', '矩阵必须恰好n行n列。')
        return report
    if pattern.get('palette') != palette['key']:
        error('COLOR-01', '矩阵的色板ID、版本或覆盖文件与当前色板不一致。')
    unknown = [[r+1, c+1, value] for r, row in enumerate(grid) for c, value in enumerate(row)
               if value is not None and (not isinstance(value, str) or value not in palette['lookup'])]
    if unknown:
        error('COLOR-01', f'有{len(unknown)}个无效色号格；示例：{unknown[:5]}')
        return report
    counts = Counter(value for row in grid for value in row if value is not None)
    total = sum(counts.values())
    report['footprint'] = grid_bounds(grid)
    if palette.get('display_profile'):
        report['display_profile'] = palette['display_profile']
        report['materials'] = {k: palette['lookup'][k]['meaning'] for k in counts if 'meaning' in palette['lookup'][k]}
        if counts.get('G1'):
            warning('COLOR-04', 'G1 实物偏黄。逐处核对用途，浅肤色优先 G18。黄色物件和金饰保留原意。', quantity=counts['G1'])
        if counts.get('G1') or counts.get('G18'):
            report['manual_checks'].append('FACE-01 核对刘海和眉眼间距。肤色合并后检查发际线，发梢下可留少量近色投影。腮红与五官另判。')
            contacts = [[y+1,x+1] for y,row in enumerate(grid) for x,code in enumerate(row)
                        if code == 'F16' and any(0 <= y+j < n and 0 <= x+i < n and grid[y+j][x+i] in ('G1','G18')
                                                for j,i in NEIGHBORS)]
            if contacts:
                warning('FACE-01','F16 与候选浅肤色相邻。确认是否为脸部阴影，注意烫后色块与明暗反转。',cells=contacts)
    if total:
        m = report['footprint']['margins']
        edges = [label for side,label in [('left','左'), ('right','右'), ('top','上'), ('bottom','下')]
                 if m[side] < MARGIN_RULE['min_margin']]
        if edges:
            error('GRID-02', '图案触及' + '、'.join(edges) + '边。请平移居中或扩大画布，四边至少各留一格空白。')
        if max(abs(m['left']-m['right']), abs(m['top']-m['bottom'])) > CENTER_RULE['tolerance']:
            warning('GRID-03', CENTER_RULE['description'], margins=m)
        for rule in RULES['rules']:
            if rule['id'] in ('STRUCT-03', 'POSE-01'):
                report['manual_checks'].append(f"{rule['id']} {rule['description']}")
    budget = pattern.get('max_colors')
    if type(budget) is not int or not 1 <= budget <= palette['count']:
        error('COLOR-02', '须记录合法的颜色上限。')
    elif len(counts) > budget:
        error('COLOR-02', f'实际{len(counts)}色，超过约定{budget}色。')
    if pattern.get('outline', 'none') not in ['dark', 'none', 'reference']:
        error('STYLE-01', 'outline须为dark、none或reference。')
    if pattern.get('outline') in ['dark', 'reference']:
        report['manual_checks'].append('结合风格检查描边封口，重点复核手脚与图层交叠处，按造型意图判断开口')
    mode = pattern.get('piece_mode', 'single')
    if mode not in ['single', 'separate']:
        error('STRUCT-01', 'piece_mode须为single或separate。')
    components = component_sets(grid)
    if not total and not allow_empty:
        error('STRUCT-01', '最终成品不能是全空矩阵。')
    if len(components) > 1 and mode != 'separate':
        error('STRUCT-01', f'发现{len(components)}个互不四邻接的组件。')
    if mode == 'separate' and not pattern.get('separate_pieces_reason'):
        error('STRUCT-01', '多件设计须说明用途，不能仅用来绕过孤豆检查。')
    cuts = articulation_points(grid)
    if cuts:
        warning('STRUCT-02', f'{len(cuts)}个单粒断点，需人工复核。', cells=[[r+1,c+1] for r,c in cuts])
    if 0 < total < n*n:
        gaps = enclosed_gaps(grid)
        if gaps:
            rule = next(r for r in RULES['rules'] if r['id'] == 'FUSE-02')
            fill = rule['fill_code']+' 透明豆' if palette['id'] == rule['palette_id'] else '本色板核实过的隔色豆'
            count = sum(region['size'] for region in gaps)
            warning(rule['id'], f'{len(gaps)} 处封闭空区，共 {count} 格。请逐处复核，先避免小孔和窄缝，必须保留时用 {fill} 填实。',
                    regions=gaps)
    rare_threshold = next(r['threshold'] for r in RULES['rules'] if r['id'] == 'COLOR-03')
    rare = {c:count for c,count in counts.items() if count < rare_threshold}
    if rare:
        warning('COLOR-03', '少用量色号，检查是否可合并或属于有效细节。', colors=rare)
    singletons = []
    for r, row in enumerate(grid):
        for c, value in enumerate(row):
            if value is not None and not any(0 <= r+dr < n and 0 <= c+dc < n and grid[r+dr][c+dc] == value for dr,dc in NEIGHBORS):
                singletons.append([r+1,c+1,value])
    if singletons:
        warning('DETAIL-01', f'{len(singletons)}个单颗异色点，不自动删除。', cells=singletons)
    contract = pattern.get('layout_contract')
    if contract:
        try:
            if pattern_path is None or not contract.get('reference_pattern'):
                raise ValueError('布局契约缺少参考矩阵相对路径。')
            ref_path = Path(pattern_path).resolve().parent / contract['reference_pattern']
            reference = read_json(ref_path)
            report['layout_comparison'] = compare_layout(pattern, reference, contract)
            if not report['layout_comparison']['passed']:
                if contract.get('lock_outside_colors') and report['layout_comparison'].get('changed_outside_regions'):
                    error('REV-01', '本轮指定部位以外的格子发生了变化。')
                else:
                    error('REF-01', '参考排布或锁定格发生变化。')
        except (ValueError, OSError, KeyError, TypeError) as exc:
            error('REF-01', str(exc))
    report.update(n=n, palette=dict(palette['key']), colors_used=len(counts), total_beads=total,
                  empty_cells=n*n-total, counts=dict(sorted(counts.items(), key=lambda pair: code_sort(pair[0]))),
                  components=[{'size':len(comp),'first_cell':[min(comp)[0]+1,min(comp)[1]+1]} for comp in components],
                  articulation_points=[[r+1,c+1] for r,c in cuts], matrix_sha256=matrix_hash(pattern))
    report['passed'] = not errors
    return report


def remove_edge_background(image, hex_value, tolerance):
    values = np.array(image.convert('RGBA'))
    h, w = values.shape[:2]
    target = np.array(rgb(hex_value))
    distance = np.max(np.abs(values[:,:,:3].astype(int) - target), axis=2)
    eligible = (distance <= tolerance) | (values[:,:,3] == 0)
    seeds = {(0,c) for c in range(w)} | {(h-1,c) for c in range(w)} | {(r,0) for r in range(h)} | {(r,w-1) for r in range(h)}
    queue = deque((r,c) for r,c in seeds if eligible[r,c])
    seen = set(queue)
    while queue:
        r,c = queue.popleft()
        values[r,c,3] = 0
        for dr,dc in NEIGHBORS:
            nr,nc = r+dr,c+dc
            if 0 <= nr < h and 0 <= nc < w and eligible[nr,nc] and (nr,nc) not in seen:
                seen.add((nr,nc)); queue.append((nr,nc))
    return Image.fromarray(values)


def image_to_pattern(image, n, palette, max_colors=12, pixel_art=False, alpha_threshold=128,
                     outline='none', outline_code='H6', allowed=None, keep_largest=False, padding=None):
    if type(n) is not int or not 1 <= n <= 300:
        raise ValueError('n必须是1至300的整数。')
    if not 1 <= alpha_threshold <= 255:
        raise ValueError('透明阈值须为1至255。')
    image = image.convert('RGBA')
    if padding is None:
        padding = max(MARGIN_RULE['min_margin'], round(n*MARGIN_RULE['suggested_ratio']))
    if type(padding) is not int or padding < MARGIN_RULE['min_margin']:
        raise ValueError('画布四边至少各留一格空白。')
    margin = padding + (1 if outline == 'dark' else 0)
    if n <= margin*2:
        raise ValueError('扣除留白与描边后没有可用格，请增加画布尺寸。')
    bbox = image.getchannel('A').point(lambda a: 255 if a >= alpha_threshold else 0).getbbox()
    if not bbox:
        raise ValueError('透明阈值下没有可转换的像素。')
    image = image.crop(bbox)
    inner = n - margin*2
    ratio = min(inner/image.width, inner/image.height)
    size = (max(1,round(image.width*ratio)), max(1,round(image.height*ratio)))
    small = image.resize(size, Image.Resampling.NEAREST if pixel_art else Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA',(n,n),(0,0,0,0))
    canvas.alpha_composite(small, ((n-size[0])//2,(n-size[1])//2))
    values = np.array(canvas)
    mask = values[:,:,3] >= alpha_threshold
    target_palette = allowed
    if outline == 'dark':
        if outline_code not in palette['lookup'] or max_colors < 2:
            raise ValueError('描边色号不合法，或颜色预算不足2色。')
        if allowed is not None and outline_code not in allowed:
            raise ValueError('描边色必须包含在允许色号列表中。')
        target_palette = [code for code in (allowed or palette['lookup']) if code != outline_code]
    codes, _ = match_colors(values[:,:,:3][mask], palette, max_colors-(outline=='dark'), target_palette)
    pattern = new_pattern(n,palette,max_colors=max_colors,outline=outline)
    for (r,c),code in zip(np.argwhere(mask),codes):
        pattern['grid'][int(r)][int(c)] = code
    operations=[]
    if keep_largest:
        parts=component_sets(pattern['grid'])
        dropped=sum(len(comp) for comp in parts[1:])
        for comp in parts[1:]:
            for r,c in comp:
                pattern['grid'][r][c]=None
        operations.append({'action':'keep-largest','removed_cells':dropped,'requires_semantic_review':True})
    if outline == 'dark':
        original=[row[:] for row in pattern['grid']]
        for r,row in enumerate(original):
            for c,code in enumerate(row):
                if code is None and any(0<=r+dr<n and 0<=c+dc<n and original[r+dr][c+dc] is not None for dr,dc in NEIGHBORS):
                    pattern['grid'][r][c]=outline_code
        operations.append({'action':'outer-four-neighbor-outline','code':outline_code})
    if not mask.any():
        raise ValueError('缩小后没有实放像素，请调整透明阈值或增加画布尺寸。')
    pattern['grid'] = center_grid(pattern['grid'], n)
    operations.append({'action':'center-on-canvas','padding':padding})
    pattern['source_kind']='direct'
    pattern['operations']=operations
    return pattern


def sample_grid(image, n, box, occupied_mask, palette, max_colors=12):
    """Known grid geometry + semantic occupancy mask; deliberately no OCR guessing."""
    if not isinstance(occupied_mask,list) or len(occupied_mask)!=n or any(not isinstance(row,list) or len(row)!=n or any(type(v) is not bool for v in row) for row in occupied_mask):
        raise ValueError('占格mask须为n×n布尔矩阵；白豆为true、空格为false。')
    x,y,w,h=box
    if min(x,y)<0 or min(w,h)<=0 or x+w>image.width or y+h>image.height or min(w/n,h/n)<6:
        raise ValueError('网格框超界，或每格少于6像素无法可靠采样。')
    data=np.array(image.convert('RGB'))
    samples=[]; positions=[]
    for r in range(n):
        for c in range(n):
            if not occupied_mask[r][c]:
                continue
            # Exclude grid lines; dominant 5-bit RGB bin rejects central text ink.
            x0=math.ceil(x+(c+.14)*w/n);x1=math.floor(x+(c+.86)*w/n)
            y0=math.ceil(y+(r+.14)*h/n);y1=math.floor(y+(r+.86)*h/n)
            crop=data[y0:y1,x0:x1].reshape(-1,3)
            bins=crop//8
            keys=bins[:,0].astype(int)*1024+bins[:,1].astype(int)*32+bins[:,2].astype(int)
            dominant=Counter(keys.tolist()).most_common(1)[0][0]
            samples.append(np.median(crop[keys==dominant],axis=0));positions.append((r,c))
    codes,_=match_colors(np.array(samples),palette,max_colors)
    pattern=new_pattern(n,palette,max_colors=max_colors,outline='reference')
    for (r,c),code in zip(positions,codes):
        pattern['grid'][r][c]=code
    pattern['source_kind']='direct'
    pattern['operations']=[{'action':'sample-known-grid','box':box,'manual_reference_review_required':True}]
    return pattern


_FONT_CACHE={}
def font(size, bold=False, explicit=None):
    key=(size,bold,explicit)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    choices=[explicit,os.environ.get('BEAD_FONT'),
             'C:/Windows/Fonts/msyhbd.ttc' if bold else 'C:/Windows/Fonts/msyh.ttc',
             '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
             '/System/Library/Fonts/PingFang.ttc']
    for path in choices:
        if path and Path(path).is_file():
            result=ImageFont.truetype(path,size)
            _FONT_CACHE[key]=result
            return result
    raise ValueError('找不到中文字体。请设置BEAD_FONT或使用--font传入支持中文的TTF/TTC。')


def ink_for(hex_value):
    channels=np.array(rgb(hex_value))/255.
    linear=np.where(channels<=.04045,channels/12.92,((channels+.055)/1.055)**2.4)
    luminance=float(linear @ np.array([.2126,.7152,.0722]))
    # Choose the larger black/white contrast ratio (at least 4.58:1).
    return '#000000' if (luminance+.05)/.05 >= 1.05/(luminance+.05) else '#FFFFFF'


def fit_text(draw,text,max_width,size,bold=False,explicit=None):
    while size>9:
        f=font(size,bold,explicit)
        if draw.textlength(str(text),font=f)<=max_width:
            return f
        size-=1
    return font(size,bold,explicit)


def save_png(image,path,metadata=None):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    info=PngImagePlugin.PngInfo()
    for key,value in (metadata or {}).items():
        info.add_itxt(key,str(value))
    image.save(path,format='PNG',pnginfo=info,dpi=(TEMPLATE['dpi'],TEMPLATE['dpi']),optimize=True)


def render_chart(pattern,palette,out,cell=None,explicit_font=None,draft=False,pattern_path=None,template=False):
    if not template:
        credits.apply(pattern)
        versions.apply(pattern)
    attributed = not template and (not draft or all(pattern.get(k) for k in credits.FIELDS))
    if attributed:
        credits.required(pattern)
    report=validate_pattern(pattern,palette,pattern_path,allow_empty=template)
    if not report['passed'] and not draft:
        raise ValueError('图纸未通过检查，未生成最终PNG：'+ '; '.join(e['message'] for e in report['errors']))
    if 'counts' not in report:
        raise ValueError('矩阵无效，无法绘制草图。')
    n=pattern['n'];cell=cell or TEMPLATE['cell_px']
    if type(cell) is not int or not TEMPLATE['minimum_cell_px']<=cell<=160:
        raise ValueError('每格像素须为36至160的整数。')
    width=max(1500,n*cell+192)
    if width>18000:
        raise ValueError('图片过宽，请降低每格像素。')
    gy=260
    margin=72
    counts=report['counts'];colors=legend_codes(counts)
    footer_y=gy+n*cell+76
    cols=TEMPLATE['legend_columns']
    square_page=pattern.get('chart_aspect')=='1:1'
    if square_page:
        # A square sheet can fit extra legend cards across while keeping each peg square.
        one_row_height=footer_y+82+136+146
        available=max(width,one_row_height)-2*margin
        minimum_card_width=365
        cols=max(cols,(available+18)//(minimum_card_width+18))
    legend_rows=max(1,math.ceil(len(colors)/cols))
    height=footer_y+82+legend_rows*136+146
    if square_page:
        width=height=max(width,height)
    gx=(width-n*cell)//2
    if width*height>90_000_000:
        raise ValueError('图片过大，请降低每格像素或格数。')
    image=Image.new('RGB',(width,height),'white');draw=ImageDraw.Draw(image)
    title=pattern.get('title','拼豆图纸')+(' · 空白模板' if template else '')
    if attributed:
        title=re.sub(r'\s*·\s*第[一二三四五六七八九十百0-9]+版(?=\s*(?:·|$))','',title).strip()
        title+='  ·  '+versions.label(pattern)
    draw.text((margin,44),title,font=fit_text(draw,title,width-margin*2,58,True,explicit_font),fill='#20282F')
    footprint=report['footprint']
    dimensions=f"画布 {n} × {n} 格"
    if footprint:
        dimensions+=f"    图案 {footprint['width']} × {footprint['height']} 格"
    subtitle=f"{dimensions}    MARD 221    {report['colors_used']} 色    共 {report['total_beads']:,} 粒"
    # Other brands are supported through custom palette JSON.
    subtitle=subtitle.replace('MARD 221',f"{palette.get('brand',palette['id'])} {palette['count']}")
    subtitle_font=fit_text(draw,subtitle,width-2*margin-(480 if attributed else 0),31,False,explicit_font)
    draw.text((margin,131),subtitle,font=subtitle_font,fill='#52606B')
    hint='逐格按色号放豆  ·  每 5 格为一个计数区'
    draw.text((margin,184),hint,font=font(26,explicit=explicit_font),fill='#697680')
    if attributed:
        left_width=max(draw.textlength(subtitle,font=subtitle_font),
                       draw.textlength(hint,font=font(26,explicit=explicit_font)))
        available=width-2*margin-left_width-60
        for key,y in [('author',131),('model',184)]:
            text=f"{credits.FIELDS[key][0]}   {pattern[key]}"
            face=fit_text(draw,text,available,29 if key=='author' else 26,key=='author',explicit_font)
            if draw.textlength(text,font=face)>available:
                raise ValueError('署名行超出版面，请缩短作者名或模型标识。')
            draw.text((width-margin,y),text,font=face,fill='#484064' if key=='author' else '#5D6676',anchor='ra')
    for r,row in enumerate(pattern['grid']):
        for c,code in enumerate(row):
            fill=palette['lookup'][code]['hex'] if code is not None else TEMPLATE['blank_fill']
            draw.rectangle((gx+c*cell,gy+r*cell,gx+(c+1)*cell,gy+(r+1)*cell),fill=fill)
    draw_counting_grid(draw,gx,gy,n,cell)
    for r,row in enumerate(pattern['grid']):
        for c,code in enumerate(row):
            if code is not None:
                f=fit_text(draw,code,cell-8,max(15,round(cell*.35)),False,explicit_font)
                draw.text((gx+(c+.5)*cell,gy+(r+.5)*cell),code,font=f,fill=ink_for(palette['lookup'][code]['hex']),anchor='mm')
    axisfont=font(max(13,min(24,round(cell*.36))),explicit=explicit_font)
    for i in range(n):
        center=(i+.5)*cell
        for point in [(gx+center,gy-25),(gx+center,gy+n*cell+26),
                      (gx-30,gy+center),(gx+n*cell+30,gy+center)]:
            draw.text(point,str(i+1),font=axisfont,fill='#51606B',anchor='mm')
    draw.text((margin,footer_y),'用豆清单',font=font(36,True,explicit_font),fill='#20282F')
    if colors:
        draw.text((margin+185,footer_y+13),'按用量从多到少',font=font(23,explicit=explicit_font),fill='#52606B')
    total_text=f"总计 {report['total_beads']:,} 粒"
    draw.text((width-margin,footer_y+8),total_text,font=font(30,True,explicit_font),fill='#20282F',anchor='ra')
    card_w=(width-2*margin-(cols-1)*18)//cols
    if not colors:
        draw.text((margin,footer_y+95),'空白模板：占格填入色号后，由最终矩阵自动统计用量。',font=font(28,explicit=explicit_font),fill='#697680')
    for k,code in enumerate(colors):
        x=margin+(k%cols)*(card_w+18);y=footer_y+76+(k//cols)*136
        draw.rounded_rectangle((x,y,x+card_w,y+118),radius=12,fill='#F8F9FA',outline='#DFE4E8',width=2)
        color=palette['lookup'][code]['hex']
        draw.rounded_rectangle((x+18,y+21,x+90,y+94),radius=8,fill=color,outline='#BFC6CC',width=2)
        draw.text((x+109,y+14),code,font=font(34,True,explicit_font),fill='#20282F')
        desc = '透明豆' if palette['lookup'][code].get('material')=='clear' else color
        draw.text((x+109,y+65),desc,font=font(22,explicit=explicit_font),fill='#65727B')
        quantity=f"{counts[code]:,} 粒"
        draw.text((x+card_w-18,y+36),quantity,font=fit_text(draw,quantity,card_w-255,28,False,explicit_font),fill='#20282F',anchor='ra')
    note_y=footer_y+82+legend_rows*136+19
    notes=[f"空格不放豆；标有白色色号的格子需要放豆。  ·  色板参考 v{palette['version']}",
           '屏幕颜色仅供参考，请以实物色卡为准。此图为阅读图纸，非 1:1 底板打印图。']
    if palette.get('display_profile'):
        notes[0]='空格不放豆。H1 为透明豆，H2 为白豆。两者均计入用量。'
        if 'G18' in counts:
            notes[0]+='  ·  G18 为浅肤色参考。'
    label='使用 fufubean · bead-patterns Skill 制作'
    if pattern.get('pattern_license')==versions.TERMS:
        label='非商业使用 · 转载须事先获准并署名   /   '+label
    elif pattern.get('pattern_license')=='MIT':
        label='MIT   /   '+label
    label_font=font(23,True,explicit_font)
    for i,line in enumerate(notes):
        reserved=draw.textlength(label,font=label_font)+30 if i==1 and attributed else 0
        draw.text((margin,note_y+i*42),line,font=fit_text(draw,line,width-margin*2-reserved,25,False,explicit_font),fill='#697680')
    attribution={}
    if attributed:
        if pattern.get('source_credit'):
            source='素材来源   '+credits.source_fields(pattern,draft=draft)['source_credit']
            space=width-2*margin-draw.textlength(notes[0],font=font(25,explicit=explicit_font))-30
            face=fit_text(draw,source,space,25,False,explicit_font)
            if face.size<16 or draw.textlength(source,font=face)>space:
                raise ValueError('来源说明过长，请精简公开署名，链接另填 --source-url。')
            draw.text((width-margin,note_y),source,font=face,fill='#484064',anchor='ra')
        draw.text((width-margin,note_y+42),label,font=label_font,fill='#645487',anchor='ra')
        attribution=credits.metadata(pattern)
        if palette.get('display_profile'):
            attribution['DisplayProfile']=palette['display_profile']
        attribution.update(Title=title,watermark=credits.MARK_VERSION)
        credits.embed(image,credits.mark(pattern,report['matrix_sha256'],draft))
    if draft:
        draw.rectangle((margin,120,margin+590,177),fill='#FFE0DA')
        draw.text((margin+295,147),'草图 · 未完成校验',font=font(36,True,explicit_font),fill='#A12B25',anchor='mm')
    save_png(image,out,{'pattern_id':pattern['id'],'matrix_sha256':report['matrix_sha256'],
                        'canvas_size':n,'footprint':json.dumps(footprint),
                        'palette':json.dumps(palette['key']), 'total_beads':report['total_beads'],
                        'colors_used':report['colors_used'],'draft':str(draft).lower(),
                        'sheet_style':TEMPLATE['sheet_style'],'legend_codes':json.dumps(colors),**attribution})
    return report


def render_preview(pattern,palette,out,scale=24):
    n=pattern['n'];im=Image.new('RGB',(n,n),'#F6F4EF')
    pixels=im.load()
    for r,row in enumerate(pattern['grid']):
        for c,code in enumerate(row):
            if code is not None:
                pixels[c,r]=tuple(palette['lookup'][code]['rgb'])
    info={'matrix_sha256':matrix_hash(pattern),'palette':json.dumps(palette['key'])}
    if palette.get('display_profile'):
        info['DisplayProfile']=palette['display_profile']
    if all(pattern.get(k) for k in credits.FIELDS):
        info.update(credits.metadata(pattern))
    save_png(im.resize((n*scale,n*scale),Image.Resampling.NEAREST),out,info)


def render_palette(palette,out,explicit_font=None):
    groups={}
    for color in palette['colors']:
        groups.setdefault(color.get('group','其他'),[]).append(color)
    cols=10;width=3000;margin=86;gap=14;tile_w=(width-2*margin-(cols-1)*gap)//cols
    tile_h=132;group_header=68
    height=260+sum(group_header+math.ceil(len(items)/cols)*(tile_h+14)+28 for items in groups.values())+170
    im=Image.new('RGB',(width,height),'white');draw=ImageDraw.Draw(im)
    title=f"{palette.get('brand','')} {palette['count']} 色参考色板"
    draw.text((margin,49),title,font=font(68,True,explicit_font),fill='#20282F')
    subtitle=f"色号 / HEX / RGB    ·    v{palette['version']}    ·    社区数字参考，实物对色优先"
    if palette.get('display_profile'):
        subtitle += '    /    G1 偏黄，预览为照片估色。G18 浅肤参考。H1 透明，H2 白色。'
    draw.text((margin,153),subtitle,font=font(31,explicit=explicit_font),fill='#65727B')
    y=248
    for group,items in groups.items():
        draw.text((margin,y),f'{group} 系列  /  {len(items)} 色',font=font(34,True,explicit_font),fill='#20282F')
        y+=group_header
        for k,item in enumerate(items):
            x=margin+(k%cols)*(tile_w+gap);ty=y+(k//cols)*(tile_h+14)
            draw.rounded_rectangle((x,ty,x+tile_w,ty+tile_h),radius=8,fill=item['hex'],outline='#BFC7CE',width=2)
            ink=ink_for(item['hex'])
            draw.text((x+tile_w/2,ty+29),item['code'],font=font(34,True,explicit_font),fill=ink,anchor='mm')
            clear=item.get('material')=='clear'
            label='透明豆' if clear else item['hex']
            detail='底色仅供识别' if clear else item.get('meaning',','.join(map(str,item['rgb'])))
            draw.text((x+tile_w/2,ty+76),label,font=font(23,explicit=explicit_font),fill=ink,anchor='mm')
            draw.text((x+tile_w/2,ty+109),detail,font=font(21,explicit=explicit_font),fill=ink,anchor='mm')
        y+=math.ceil(len(items)/cols)*(tile_h+14)+28
    draw.text((margin,y+8),'HansBug/pindou-color-data（MIT Data，©2026 HansBug） · fufubean 拼豆工坊',font=font(25,explicit=explicit_font),fill='#697680')
    draw.text((margin,y+58),'不含扩展效果色。屏幕与拍照色值不是品牌官方测色标准，不同批次或品牌需重新核对。',font=font(25,explicit=explicit_font),fill='#697680')
    info={'palette':json.dumps(palette['key']),'source':palette.get('source',{}).get('url','')}
    if palette.get('display_profile'):
        info['DisplayProfile']=palette['display_profile']
    save_png(im,out,info)


def record_pattern(pattern_path,chart,preview,library_path,palette,feedback='unreviewed'):
    pattern_path=Path(pattern_path).resolve();chart=Path(chart).resolve();preview=Path(preview).resolve()
    library_path=Path(library_path).resolve();repo=library_path.parent.parent
    pattern=read_json(pattern_path);report=validate_pattern(pattern,palette,pattern_path)
    attribution=credits.required(pattern)
    if not report['passed']:
        raise ValueError('未通过校验，不能记录为最终图纸。')
    for path in [pattern_path,chart,preview]:
        if not path.is_file() or not path.is_relative_to(repo):
            raise ValueError('归档文件必须已存在且位于工作仓库内。')
    with Image.open(chart) as im:
        if im.info.get('matrix_sha256') != report['matrix_sha256'] or im.info.get('draft')!='false':
            raise ValueError('PNG与最终矩阵不一致，或仍是草图。')
        credits.check_chart(im,pattern,report['matrix_sha256'])
        if pattern.get('chart_aspect')=='1:1' and im.width!=im.height:
            raise ValueError('此图纸指定了正方形版面，请重新导出高清 PNG。')
    with Image.open(preview) as im:
        credits.check_preview(im,pattern,report['matrix_sha256'])
    if feedback not in ['unreviewed','accepted','saved','needs-revision','not-selected']:
        raise ValueError('未知反馈状态。')
    index=read_json(library_path) if library_path.exists() else {'schema':'bead-library/v1','patterns':[]}
    entry={'id':pattern['id'],'title':pattern['title'],**attribution,'n':pattern['n'],'palette':pattern['palette'],
           'max_colors':pattern['max_colors'],'colors_used':report['colors_used'],'total_beads':report['total_beads'],
           'outline':pattern.get('outline','none'),'tags':pattern.get('tags',[]),'mode':pattern.get('brief',{}).get('mode','unknown'),
           'matrix_sha256':report['matrix_sha256'],'pattern':pattern_path.relative_to(repo).as_posix(),
           'chart':chart.relative_to(repo).as_posix(),'preview':preview.relative_to(repo).as_posix(),
           'feedback':feedback,'notes':pattern.get('review_notes',[]),'sources':pattern.get('brief',{}).get('sources',[])}
    entry.update(versions.fields(pattern))
    entry.update(credits.source_fields(pattern))
    if index.get('final_only'):
        versions.validate(pattern,public=True)
        folder = repo / 'library' / 'finished' / pattern['id']
        if (feedback != 'accepted' or folder.parent != repo / 'library' / 'finished'
                or [pattern_path, chart, preview] != [folder / name for name in ('pattern.json','pattern.png','preview.png')]):
            raise ValueError('公开索引只收录已确认且位于 library/finished/<id>/ 的定稿。试作请用 work/library/index.json。')
        entry.pop('notes')
        entry.pop('sources')
    existing=next((item for item in index['patterns'] if item['id']==entry['id']),None)
    if existing and existing['matrix_sha256']!=entry['matrix_sha256']:
        raise ValueError('同ID已有不同图纸；请增加版本号，不覆盖历史。')
    if index.get('final_only'):
        if not existing:
            versions.check_next(entry,index['patterns'])
        elif (versions.fields(existing)!=versions.fields(entry) or credits.required(existing)!=attribution
              or credits.source_fields(existing)!=credits.source_fields(pattern)):
            raise ValueError('已发布版的署名或版本记录不可改写，请创建新的修订版。')
        if entry.get('previous_id'):
            prev=next(p for p in index['patterns'] if p['id']==entry['previous_id'])
            if prev.get('series'):
                entry['series']=prev['series']
        elif pattern.get('series'):
            entry['series']=pattern['series']
    if existing:
        # Re-running record must not erase a later explicit user review.
        entry={**existing, **entry, 'feedback':existing.get('feedback',feedback)}
        index['patterns'][index['patterns'].index(existing)]=entry
    else:
        index['patterns'].append(entry)
    write_json(library_path,index)
    return entry


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--palette',default=str(DEFAULT_PALETTE))
    parser.add_argument('--overrides')
    parser.add_argument('--font')
    sub=parser.add_subparsers(dest='command',required=True)
    validate=sub.add_parser('validate');validate.add_argument('pattern');validate.add_argument('--report')
    reframe=sub.add_parser('reframe',help='将现有色号矩阵居中放到新画布，只调整四周空格')
    reframe.add_argument('pattern',type=Path)
    reframe.add_argument('--size',type=int,required=True)
    reframe.add_argument('--id',required=True)
    reframe.add_argument('--out',type=Path,required=True)
    render=sub.add_parser('render');render.add_argument('pattern');render.add_argument('--out',required=True);render.add_argument('--preview');render.add_argument('--cell',type=int);render.add_argument('--draft',action='store_true');render.add_argument('--report')
    convert=sub.add_parser('convert');convert.add_argument('image');convert.add_argument('--size',type=int,required=True);convert.add_argument('--out',required=True);convert.add_argument('--title',default='图片转拼豆');convert.add_argument('--id',default='converted-v1');convert.add_argument('--max-colors',type=int,default=12);convert.add_argument('--pixel-art',action='store_true');convert.add_argument('--alpha-threshold',type=int,default=128);convert.add_argument('--outline',choices=['dark','none'],default='none');convert.add_argument('--outline-code',default='H6');convert.add_argument('--allow-codes');convert.add_argument('--remove-bg');convert.add_argument('--bg-tolerance',type=int,default=16);convert.add_argument('--keep-largest',action='store_true');convert.add_argument('--crop',type=int,nargs=4,metavar=('X','Y','W','H'))
    convert.add_argument('--padding',type=int,help='描边外每侧预留的空格数，至少 1 格，默认约为画布边长的 10%%')
    sample=sub.add_parser('sample-grid');sample.add_argument('image');sample.add_argument('--size',type=int,required=True);sample.add_argument('--box',type=float,nargs=4,required=True);sample.add_argument('--mask',required=True);sample.add_argument('--out',required=True);sample.add_argument('--max-colors',type=int,default=12)
    blank=sub.add_parser('template');blank.add_argument('--size',type=int,required=True);blank.add_argument('--out',required=True);blank.add_argument('--cell',type=int)
    atlas=sub.add_parser('palette-chart');atlas.add_argument('--out',required=True)
    record=sub.add_parser('record');record.add_argument('pattern');record.add_argument('--chart',required=True);record.add_argument('--preview',required=True);record.add_argument('--library',required=True);record.add_argument('--feedback',default='unreviewed')
    for command in (convert,sample,render):
        command.add_argument('--source-kind',choices=credits.SOURCE_KINDS,help='直接转图 direct、二创改编 adapted 或仅参考人设 inspired')
        command.add_argument('--source-credit',help='可公开的素材来源。直接转图先问用户，确实不清楚时填“不明来源”')
        command.add_argument('--source-url',help='可选的公开原链接')
        command.add_argument('--author',help='图纸作者的公开署名，优先于矩阵和本机默认值')
        command.add_argument('--model',help='实际制图模型，可填多个。没有使用模型请写“纯手工”')
    render.add_argument('--previous',type=Path,help='上一正式版的 pattern.json，须使用不同 ID')
    render.add_argument('--bump',choices=versions.BUMP,help='按语义化版本规则递增')
    render.add_argument('--changes',help='本版对外可见的改动说明')
    render.add_argument('--release-date',help='实际发布日期 YYYY-MM-DD')
    render.add_argument('--adopt-terms',action='store_true',help='图纸作者明确同意采用 fufubean 图纸使用公约后使用')
    inspect=sub.add_parser('read-mark',help='独立读取图纸像素暗水印，与 PNG 信息及可选的矩阵对照')
    inspect.add_argument('chart')
    inspect.add_argument('--pattern',help='对照原始 pattern.json 的署名、模型、ID 和矩阵摘要')
    args=parser.parse_args(argv)
    if args.command=='read-mark':
        with Image.open(args.chart) as image:
            result=credits.read_mark(image)
        if args.pattern:
            original=read_json(args.pattern)
            result['pattern_matches']=result['watermark']==credits.mark(original,matrix_hash(original))
        print(json.dumps(result,ensure_ascii=False,indent=2))
        return 2 if result['metadata']=='conflict' or result.get('pattern_matches') is False else 0
    def prepare_credits(pattern):
        credits.apply(pattern,author=args.author,model=args.model)
        for field in credits.SOURCE_FIELDS:
            value=getattr(args,field)
            if value is not None:
                pattern[field]=value.strip()
        try:
            pattern.update(credits.source_fields(pattern))
        except ValueError as exc:
            print(f'素材来源提醒：{exc}',file=sys.stderr)
        try:
            credits.required(pattern)
        except ValueError as exc:
            print(f'署名提醒：{exc} 正式导出前须补全。',file=sys.stderr)
        else:
            print(f"请核对公开署名：图纸作者 {pattern['author']} · 制图模型 {pattern['model']}",file=sys.stderr)
    palette=load_palette(args.palette,args.overrides)
    if args.command=='reframe':
        if args.out.exists():
            raise ValueError('目标文件已存在，请另选新路径，保留原版。')
        source=read_json(args.pattern)
        reference=os.path.relpath(args.pattern.resolve(),args.out.resolve().parent)
        pattern=reframe_pattern(source,args.size,args.id,reference)
        report=validate_pattern(pattern,palette,args.out)
        if not report['passed']:
            raise ValueError('换画布校验失败。'+' '.join(e['message'] for e in report['errors']))
        write_json(args.out,pattern)
        print(json.dumps({'pattern':str(args.out),'n':args.size,'footprint':report['footprint'],
                          'beads':report['total_beads'],'warnings':report['warnings']},ensure_ascii=False))
        return 0
    if args.command=='validate':
        report=validate_pattern(read_json(args.pattern),palette,args.pattern)
        if args.report:write_json(args.report,report)
        print(json.dumps(report,ensure_ascii=False,indent=2));return 0 if report['passed'] else 2
    if args.command=='convert':
        with Image.open(args.image) as source:
            image=source.convert('RGBA')
        if args.crop:
            x,y,w,h=args.crop
            if min(x,y)<0 or min(w,h)<=0 or x+w>image.width or y+h>image.height:
                raise ValueError('裁剪范围无效。')
            image=image.crop((x,y,x+w,y+h))
        if args.remove_bg:
            if not 0<=args.bg_tolerance<=255:raise ValueError('背景容差须为0至255。')
            image=remove_edge_background(image,args.remove_bg,args.bg_tolerance)
        pattern=image_to_pattern(image,args.size,palette,args.max_colors,args.pixel_art,args.alpha_threshold,args.outline,args.outline_code,args.allow_codes.split(',') if args.allow_codes else None,args.keep_largest,args.padding)
        pattern.update(id=args.id,title=args.title,brief={'mode':'image','source_sha256':hashlib.sha256(Path(args.image).read_bytes()).hexdigest(),'background_removed':bool(args.remove_bg),'created_local_date':datetime.now().astimezone().date().isoformat()})
        prepare_credits(pattern)
        write_json(args.out,pattern)
        report=validate_pattern(pattern,palette,args.out);write_json(Path(args.out).with_suffix('.report.json'),report)
        print(json.dumps({'pattern':args.out,'passed':report['passed'],'colors':report.get('colors_used'),'beads':report.get('total_beads'),'errors':report['errors']},ensure_ascii=False));return 0
    if args.command=='sample-grid':
        if not 1<=args.size<=300:raise ValueError('格数须为1至300。')
        with Image.open(args.image) as source:
            pattern=sample_grid(source,args.size,args.box,read_json(args.mask),palette,args.max_colors)
        prepare_credits(pattern)
        pattern['review_status']='needs-reference-review';write_json(args.out,pattern);print(args.out);return 0
    if args.command=='render':
        pattern=read_json(args.pattern)
        before=pattern.copy()
        prepare_credits(pattern)
        previous=None
        if args.previous:
            if any(Path(p).resolve().parent==args.previous.resolve().parent
                   for p in (args.pattern,args.out,args.preview) if p):
                raise ValueError('请把新版本放在独立目录，避免覆盖旧版。')
            previous=read_json(args.previous)
        versions.apply(pattern,previous=previous,change=args.bump,changes=args.changes,
                       released_on=args.release_date,adopt=args.adopt_terms)
        # Published directories are immutable. Catch accidental in-place edits
        # before either PNG or the matrix is written, not just at record time.
        for path in (args.pattern,args.out,args.preview,args.report):
            if not path:
                continue
            folder=Path(path).resolve().parent
            index=folder.parent.parent/'index.json'
            if folder.parent.name=='finished' and index.is_file():
                existing=next((r for r in read_json(index)['patterns'] if r['id']==folder.name),None)
                if existing and versions.public_entry(existing) and (args.draft or pattern['id']!=existing['id']
                        or matrix_hash(pattern)!=existing['matrix_sha256'] or versions.fields(pattern)!=versions.fields(existing)
                        or credits.required(pattern)!=credits.required(existing)
                        or credits.source_fields(pattern)!=credits.source_fields(existing)):
                    raise ValueError('已发布的图纸不可就地改写。请用新 ID、新目录和 --previous 创建下一版。')
        report=render_chart(pattern,palette,args.out,args.cell,args.font,args.draft,args.pattern)
        if args.preview:render_preview(pattern,palette,args.preview)
        if before!=pattern:write_json(args.pattern,pattern)
        if args.report:write_json(args.report,report)
        print(json.dumps({'out':args.out,'passed':report['passed'],'total_beads':report['total_beads'],'colors_used':report['colors_used']},ensure_ascii=False));return 0
    if args.command=='template':
        if not 1<=args.size<=300:raise ValueError('格数须为1至300。')
        pattern=new_pattern(args.size,palette,'拼豆格纸',f'blank-{args.size}',min(12,palette['count']))
        render_chart(pattern,palette,args.out,args.cell,args.font,template=True);print(args.out);return 0
    if args.command=='palette-chart':
        render_palette(palette,args.out,args.font);print(args.out);return 0
    if args.command=='record':
        result=record_pattern(args.pattern,args.chart,args.preview,args.library,palette,args.feedback)
        print(json.dumps(result,ensure_ascii=False));return 0
    return 0


if __name__=='__main__':
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8')
    try:
        raise SystemExit(main())
    except (OSError,ValueError,KeyError,TypeError) as exc:
        print(f'错误：{exc}',file=sys.stderr)
        raise SystemExit(2)
