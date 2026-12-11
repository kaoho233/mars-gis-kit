"""Open every sample layer and verify ArcMap delivery constraints."""
import argparse
from pathlib import Path
import fiona
import numpy as np
import rasterio as rio
from shapely.geometry import shape
from pyproj import CRS
from utils import R, DEG


def check(folder):
    required = {"elev_m.tif","hillshade.tif","ctx_dn.tif","albedo_x1e4.tif","contour50.shp",
                "contour200.shp","terrain_zones.shp","units.shp","contacts.shp","structure.shp"}
    missing = required.difference(p.name for p in folder.iterdir())
    if missing:
        raise ValueError(f"Missing sample layers {sorted(missing)}")
    for path in folder.iterdir():
        assert path.stat().st_size < 2_000_000_000 and path.name.isascii(), path
        if path.suffix not in (".tif",".shp"):
            continue
        assert path.with_suffix(".prj").is_file(), path
        if path.suffix==".tif":
            with rio.open(path) as src:
                crs=CRS(src.crs)
                assert src.profile["tiled"] and src.compression.value in ("DEFLATE","LZW"), path
                assert src.dtypes[0] in ("uint8","int16","uint16") and src.overviews(1), path
                assert Path(str(path)+".ovr").exists() and src.read(1,masked=True).count()>0, path
                if path.name=="elev_m.tif":
                    point=next(src.sample([(77.4298*DEG,18.4663*DEG)]))[0]
                    assert -4000 < point < -1000, point
        else:
            for suffix in (".dbf",".shx",".cpg"):
                assert path.with_suffix(suffix).is_file(), path
            with fiona.open(path) as src:
                crs=CRS(src.crs_wkt)
                assert all(len(k)<=10 and k.isascii() for k in src.schema["properties"]),path
                for feature in src:
                    geom=shape(feature.geometry)
                    assert geom.is_valid and not geom.is_empty,path
                    if path.stem.startswith("contour"):
                        interval=int(path.stem[7:])
                        z=feature.properties["elev_m"]
                        assert z%interval==0 and feature.properties["is_index"]==int(z%(5*interval)==0)
        assert crs.is_projected and abs(crs.ellipsoid.semi_major_metre-R)<.01,path
    print(f"Validated {len(required)} layers in {folder.name}")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder",type=Path)
    check(parser.parse_args().folder)
