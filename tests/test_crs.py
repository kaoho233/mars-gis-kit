import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from utils import MARS, R, DEG, grid
from pyproj import CRS

class CoordinateTests(unittest.TestCase):
    def test_projected_sphere(self):
        crs=CRS(MARS)
        self.assertTrue(crs.is_projected)
        self.assertEqual(crs.ellipsoid.semi_major_metre,R)
        self.assertEqual(crs.ellipsoid.semi_minor_metre,R)
    def test_jezero(self):
        shape,t=grid([77.1,18.2,77.7,18.7],40)
        col,row=(~t)*(77.4298*DEG,18.4663*DEG)
        self.assertTrue(0<col<shape[1] and 0<row<shape[0])
