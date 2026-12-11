"""Verify native tile coverage, on-disk values and global polygon areas."""
import json
import math
from pathlib import Path
import argparse
import numpy as np
import rasterio as rio
import fiona
from utils import DEG,R


def check(folder,source):
    rows=[]
    with rio.open(source) as original:
        for north in range(90,-90,-30):
            for west in range(0,360,30):
                tile=folder/f"e{west:03d}_n{north:+03d}"
                with rio.open(tile/"elev_m.tif") as src:
                    assert src.shape==(3840,3840) and src.overviews(1),tile
                    assert abs(src.bounds.left/DEG-west)<1e-8 and abs(src.bounds.top/DEG-north)<1e-8,tile
                    coords=[(i,j) for i,j in [(0,0),(371,275),(1920,1920),(3839,3839)]]
                    for row,col in coords:
                        x,y=src.xy(row,col)
                        expected=next(original.sample([((x+180*DEG)%(360*DEG)-180*DEG,y)]))[0]
                        actual=next(src.sample([(x,y)]))[0]
                        assert actual==expected,(tile.name,row,col,int(expected),int(actual))
                with rio.open(tile/"hillshade.tif") as ds:
                    assert ds.shape==(3840,3840) and ds.overviews(1)
                with fiona.open(tile/"contours.shp") as lines:
                    rows.append({"tile":tile.name,"contours":len(lines)})
    with fiona.open(folder/"terrain_zones.shp") as polygons:
        area=sum(f.properties["area_km2"] for f in polygons)
    sphere=4*math.pi*R**2/1e6
    assert abs(area/sphere-1)<.01
    assert max(p.stat().st_size for p in folder.rglob("*") if p.is_file())<2_000_000_000
    return {"tiles":len(rows),"native_pixel_comparisons":4*len(rows),
            "native_contour_segments":sum(row["contours"] for row in rows),
            "zone_area_km2":area,"sphere_area_km2":sphere}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder",type=Path)
    parser.add_argument("source",type=Path)
    args=parser.parse_args()
    print(json.dumps(check(args.folder,args.source),indent=2))
