"""Regression checks for FUSE-02, run with unittest discovery."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import bead


class EnclosedGapsTest(unittest.TestCase):
    def test_corners_do_not_open_a_pocket(self):
        grid = [[None, 'H2', 'H2'], ['H2', None, 'H2'], ['H2'] * 3]
        self.assertEqual(bead.enclosed_gaps(grid), [{'size': 1, 'cells': [[2, 2]]}])
        grid[1][0] = None
        self.assertEqual(bead.enclosed_gaps(grid), [])

    def test_closed_bend_and_separate_pin_hole(self):
        grid = [['H16'] * 7 for _ in range(7)]
        for row, col in [(2, 2), (3, 2), (3, 3), (4, 4), (5, 6), (5, 7)]:
            grid[row-1][col-1] = None
        self.assertEqual(bead.enclosed_gaps(grid), [
            {'size': 3, 'cells': [[2, 2], [3, 2], [3, 3]]},
            {'size': 1, 'cells': [[4, 4]]},
        ])

    def test_validation_is_read_only_and_h1_counts_separately(self):
        palette = bead.load_palette()
        pattern = bead.new_pattern(5, palette)
        grid = pattern['grid'] = [['H2'] * 5 for _ in range(5)]
        grid[2][2] = None
        original = deepcopy(pattern)
        report = bead.validate_pattern(pattern, palette)
        self.assertEqual(pattern, original)
        gaps = [w for w in report['warnings'] if w['rule'] == 'FUSE-02']
        self.assertEqual(gaps[0]['regions'], [{'size': 1, 'cells': [[3, 3]]}])
        grid[2][2] = 'H1'
        filled = bead.validate_pattern(pattern, palette)
        self.assertFalse(any(w['rule'] == 'FUSE-02' for w in filled['warnings']))
        self.assertEqual(filled['counts'], {'H1': 1, 'H2': 24})
        self.assertEqual(filled['total_beads'], 25)
        self.assertEqual(filled['colors_used'], 2)
        self.assertEqual(len(filled['components']), 1)


if __name__ == '__main__':
    unittest.main()
