"""MARD material, physical swatch and small-face regression checks."""
import json
from copy import deepcopy
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bead


class MaterialTest(unittest.TestCase):
    def setUp(self):
        self.palette = bead.load_palette()

    def test_preserve_codebook_and_only_change_two_previews(self):
        raw = bead.read_json(bead.DEFAULT_PALETTE)
        lookup = self.palette['lookup']
        changed = set()
        self.assertEqual(len(lookup), 221)
        for c in raw['colors']:
            current = lookup[c['code']]
            self.assertEqual(tuple(current['rgb']), tuple(bead.rgb(current['hex'])))
            if c['hex'] != current['hex']:
                changed.add(c['code'])
                self.assertEqual(c['hex'], current['reference_hex'])
        self.assertEqual(changed, {'G1', 'H1'})
        self.assertEqual(lookup['H1']['material'], 'clear')
        self.assertEqual(lookup['H2']['hex'], '#FFFFFF')
        self.assertLess(lookup['G1']['rgb'][2], lookup['G18']['rgb'][2])

    def test_clear_is_explicit_only(self):
        p = self.palette
        pixels = [p['lookup'][code]['rgb'] for code in ('H1', 'H2', 'G18')]
        for budget in (1, 3):
            matches, used = bead.match_colors(pixels, p, budget)
            self.assertNotIn('H1', matches + used)
        self.assertEqual(bead.match_colors(pixels, p, allowed=['H1', 'H2'])[1], ['H2'])
        with self.assertRaisesRegex(ValueError, '透明'):
            bead.match_colors(pixels, p, allowed=['H1'])
        pattern = bead.new_pattern(5, p)
        pattern['grid'][2][1:4] = ['H2', 'H1', 'H2']
        report = bead.validate_pattern(pattern, p)
        self.assertTrue(report['passed'])
        self.assertEqual(report['counts'], {'H2': 2, 'H1': 1})
        self.assertEqual(report['materials']['H1'], '透明豆')

    def test_local_patch_keeps_material_and_wins_over_display(self):
        with TemporaryDirectory() as d:
            f = Path(d) / 'sample.json'
            f.write_text(json.dumps(dict(schema='bead-palette-overrides/v1',
                base_id=self.palette['id'], base_version=self.palette['version'],
                version='sample', source='sample', colors={'G1': '#FEDCBA', 'H1': '#FFFFFF'})))
            patched = bead.load_palette(overrides=f)
        self.assertEqual(patched['lookup']['G1']['hex'], '#FEDCBA')
        self.assertEqual(patched['lookup']['H1']['material'], 'clear')
        self.assertEqual(bead.match_colors([[255, 255, 255]], patched)[0], ['H2'])
        self.assertNotEqual(patched['key'], self.palette['key'])

    def test_skin_review_does_not_repaint_other_details(self):
        p = bead.new_pattern(7, self.palette)
        p['grid'][3][1:6] = ['G1', 'F16', 'F14', 'G18', 'F16']
        p['grid'][2][3] = 'F16'
        before = deepcopy(p)
        r = bead.validate_pattern(p, self.palette)
        self.assertTrue(r['passed'])
        self.assertEqual(p, before)
        warnings = {w['rule']: w for w in r['warnings']}
        self.assertEqual(warnings['COLOR-04']['quantity'], 1)
        self.assertEqual(warnings['FACE-01']['cells'], [[4, 3], [4, 6]])
        p['grid'][3][1:6] = ['G18', 'G18', 'F14', 'G18', 'G18']
        report = bead.validate_pattern(p, self.palette)
        self.assertFalse({'FACE-01', 'COLOR-04'} & {w['rule'] for w in report['warnings']})
        self.assertTrue(any('FACE-01' in msg for msg in report['manual_checks']))

    def test_unrelated_palette_ignores_mard_rules(self):
        raw = bead.read_json(bead.DEFAULT_PALETTE)
        raw['id'] = 'unrelated'
        with TemporaryDirectory() as d:
            f = Path(d) / 'other.json'
            f.write_text(json.dumps(raw))
            other = bead.load_palette(f)
        self.assertNotIn('display_profile', other)
        self.assertNotIn('material', other['lookup']['H1'])
        p = bead.new_pattern(5, other)
        p['grid'][2][1:4] = ['G1', 'F16', 'G18']
        r = bead.validate_pattern(p, other)
        self.assertFalse({'FACE-01', 'COLOR-04'} & {w['rule'] for w in r['warnings']})
