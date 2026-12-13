"""Rebuild the independent vector reference for the JavaScript corridor test."""
import json
from pathlib import Path
import unittest

from shapely.geometry import LineString


class CorridorReference(unittest.TestCase):
    def test_projected_buffers(self):
        source = Path(__file__).resolve().parents[1] / "docs/examples/jezero_routes.json"
        features = json.loads(source.read_text(encoding="utf-8"))["features"]
        lines = [LineString(f["geometry"]["paths"][0]) for f in features]
        for radius, percent, area in [
            (50, 6.55812201, 118949.258),
            (100, 15.70384301, 527878.136),
            (250, 32.57460861, 2435948.797),
            (500, 54.98761923, 7280726.587),
        ]:
            with self.subTest(radius=radius):
                a, b = [line.buffer(radius, quad_segs=128) for line in lines]
                shared = a.intersection(b).area
                self.assertAlmostEqual(shared, area, delta=0.01)
                self.assertAlmostEqual(100 * shared / a.union(b).area, percent, delta=1e-6)
