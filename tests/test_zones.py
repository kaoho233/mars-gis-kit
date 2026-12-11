import sys
import unittest
import math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from vectors import classify,area_km2,zone_records,contour_records
from utils import R, DEG
from affine import Affine
import numpy as np
from shapely.geometry import box

class TerrainTests(unittest.TestCase):
    def test_boundaries(self):
        self.assertEqual(classify(np.array([np.nan,-2001,-2000,1000,1001]),[-2000,1000]).tolist(),[0,1,2,2,3])
    def test_sphere(self):
        self.assertAlmostEqual(area_km2(box(0,-90*DEG,360*DEG,90*DEG)),4*math.pi*R**2/1e6,places=5)
    def test_fragment(self):
        z=np.zeros((4,4),"float32")
        z[1,1]=-3000
        features=list(zone_records(z,Affine(1000,0,0,0,-1000,4000),[-2000,1000],2))
        self.assertEqual(len(features),1)
        self.assertEqual(features[0][1]["zone"],"transition")
        self.assertAlmostEqual(features[0][1]["area_km2"],16,places=4)
    def test_index(self):
        z=np.tile(np.arange(-650,651,100),(5,1))
        records=list(contour_records(z,Affine(1,0,0,0,-1,5),100))
        self.assertEqual({a["elev_m"] for _,a in records if a["is_index"]},{-500,0,500})
