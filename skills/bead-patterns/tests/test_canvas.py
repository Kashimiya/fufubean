"""Check canvas margins, exact recentering and the output path."""
from contextlib import redirect_stdout
from copy import deepcopy
from io import StringIO
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bead


class CanvasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.palette = bead.load_palette()

    def pattern(self, n=32):
        p = bead.new_pattern(n, self.palette)
        p.update(author='测试作者', model='纯手工')
        return p

    def test_each_edge_blocks_regular_output(self):
        for row, col, code in [(0, 5, 'H2'), (31, 5, 'H1'), (5, 0, 'H16'), (5, 31, 'C7')]:
            with self.subTest(row=row, col=col), TemporaryDirectory() as d:
                p = self.pattern()
                p['grid'][row][col] = code
                report = bead.validate_pattern(p, self.palette)
                self.assertEqual([e['rule'] for e in report['errors']], ['GRID-02'])
                path = Path(d)/'chart.png'
                with self.assertRaisesRegex(ValueError, '触及'):
                    bead.render_chart(p, self.palette, path)
                self.assertFalse(path.exists())

    def test_empty_template_and_unbalanced_grid(self):
        p = self.pattern()
        report = bead.validate_pattern(p, self.palette, allow_empty=True)
        self.assertTrue(report['passed'])
        self.assertIsNone(report['footprint'])
        p['grid'][2][1] = 'H2'
        snapshot = deepcopy(p)
        report = bead.validate_pattern(p, self.palette)
        self.assertEqual(p, snapshot)
        self.assertIn('GRID-03', [w['rule'] for w in report['warnings']])
        self.assertTrue(report['passed'])
        with self.assertRaises(ValueError):
            bead.center_grid(self.pattern()['grid'], 40)

    def test_reframe_uses_occupied_bounds_not_old_page(self):
        p = self.pattern()
        for row in p['grid']:
            row[2:32] = ['H2']*30
        p['grid'][14][15:18] = ['H16', 'H1', None]
        snapshot = deepcopy(p)
        result = bead.center_grid(p['grid'], 40)
        self.assertEqual(p, snapshot)
        self.assertEqual(bead.grid_bounds(result),
                         dict(width=30, height=32, margins=dict(left=5, right=5, top=4, bottom=4)))
        self.assertEqual([r[5:35] for r in result[4:36]], [r[2:] for r in p['grid']])
        self.assertEqual(bead.center_grid(result, 40), result)
        with self.assertRaisesRegex(ValueError, '34×34'):
            bead.center_grid(result, 33)

    def test_convert_reserves_space_outside_outline(self):
        im = Image.new('RGBA', (84, 55))
        im.paste('white', (1, 0, 41, 20))
        for outline in ('none', 'dark'):
            p = bead.image_to_pattern(im, 40, self.palette, outline=outline, pixel_art=True)
            p.update(source_credit='测试用白色矩形', author='测试作者', model='纯手工')
            report = bead.validate_pattern(p, self.palette)
            self.assertTrue(report['passed'])
            self.assertEqual(report['footprint']['width'], 32)
            self.assertGreaterEqual(min(report['footprint']['margins'].values()), 4)
        explicit = bead.image_to_pattern(im, 32, self.palette, padding=2)
        self.assertEqual(bead.grid_bounds(explicit['grid'])['width'], 28)
        for padding in (0, -1, 20):
            with self.assertRaises(ValueError):
                bead.image_to_pattern(im, 40, self.palette, padding=padding)

    def test_cli_reframe_preserves_source_and_locks_relative_layout(self):
        with TemporaryDirectory() as d, redirect_stdout(StringIO()):
            p = self.pattern()
            p.update(source_kind='inspired', source_credit='原作', version='1.0.0', work_id='stable',
                     tags=['32格'], released_on='2026-12-21')
            p['grid'][0][:3] = ['H2', 'H16', 'C7']
            src, dst = Path(d)/'input.json', Path(d)/'proof'/'pattern.json'
            bead.write_json(src, p)
            command = ['reframe', str(src), '--id', 'proof', '--size', '40', '--out', str(dst)]
            self.assertEqual(bead.main(command), 0)
            self.assertEqual(bead.read_json(src), p)
            with self.assertRaises(ValueError):
                bead.main(command)
            q = bead.read_json(dst)
            self.assertNotIn('released_on', q)
            self.assertEqual(q['tags'], ['40格'])
            for k in ('author', 'model', 'palette', 'work_id', 'source_credit'):
                self.assertEqual(q[k], p[k])
            report = bead.validate_pattern(q, self.palette, dst)
            self.assertTrue(report['passed'])
            self.assertEqual(report['footprint']['margins'], dict(left=18, right=19, top=19, bottom=20))
            self.assertFalse(any(w['rule'] == 'GRID-03' for w in report['warnings']))
            q['grid'][19][18] = 'H1'
            self.assertIn('REV-01', [e['rule'] for e in bead.validate_pattern(q, self.palette, dst)['errors']])
            self.assertFalse(bead.compare_layout(q, p, {})['passed'])


if __name__ == '__main__':
    unittest.main()
