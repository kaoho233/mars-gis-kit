"""Build the offline Jezero browser atlas from the verified regional products."""
import base64
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
import fiona
from PIL import Image, ImageFilter
from shapely.geometry import shape
from shapely.affinity import affine_transform
from utils import DEG, ROOT, WKT

source = ROOT / "output/sample"
dest = ROOT / "docs/atlas"
dest.mkdir(exist_ok=True)
with rasterio.open(source/"elev_m.tif") as src:
    dem = src.read(1).astype("<i2")
    tr = src.transform
    info = dict(width=src.width, height=src.height, west=tr.c, north=tr.f,
                cell=tr.a, degree=DEG, wkt=WKT, nodata=int(src.nodata))
with rasterio.open(source/"ctx_dn.tif") as src:
    pixels = src.read(1, masked=True).filled(0).astype(float)
if len(sys.argv) > 1:
    from build import image_from_archive
    from affine import Affine
    pixels = image_from_archive(Path(sys.argv[1]), (dem.shape[0]*4,dem.shape[1]*4),
                                tr * Affine.scale(.25))
lo, hi = np.nanpercentile(pixels,[.3,99.7])
grey = np.nan_to_num(np.clip((pixels-lo)/(hi-lo),0,1))
stops = [[28,20,19],[86,51,38],[155,92,61],[213,151,107],[246,211,171]]
rgb = np.stack([np.interp(grey,np.linspace(0,1,5),channel) for channel in zip(*stops)],-1)
image = Image.fromarray(rgb.astype("uint8")).filter(ImageFilter.UnsharpMask(2,80,2))
image.save(dest/"jezero.jpg",quality=91)
info["heights"] = base64.b64encode(dem.tobytes()).decode()
def coordinates(geom):
    g = affine_transform(geom,[1/tr.a,0,0,1/tr.e,-tr.c/tr.a,-tr.f/tr.e])
    return np.array(g.coords).round(2).tolist()
info["contours"] = []
with fiona.open(source/"contour50.shp") as lines:
    for row in lines:
        g = shape(row.geometry)
        for part in getattr(g,"geoms",[g]):
            info["contours"].append([row.properties["elev_m"],coordinates(part)])
info["units"] = []
with fiona.open(source/"units.shp") as units:
    for row in units:
        g = shape(row.geometry)
        for part in getattr(g,"geoms",[g]):
            info["units"].append([row.properties["unit"],row.properties["unitdesc"],coordinates(part.exterior)])
(dest/"grid.js").write_text("const terrain = "+json.dumps(info,separators=(",",":"))+";\n",encoding="ascii")
