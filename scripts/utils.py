"""Common sphere, grid conventions, GeoTIFF and vector writers."""
from pathlib import Path
import math
import fiona
import numpy as np
import rasterio as rio
from affine import Affine
from rasterio.warp import reproject, Resampling
from rasterio.crs import CRS
from shapely.geometry import mapping

ROOT = Path(__file__).resolve().parents[1]
WKT = (ROOT / "config/mars_eqc.prj").read_text().strip()
MARS = CRS.from_wkt(WKT)
R = 3396190.
DEG = math.pi * R / 180
VOID = -32768


def grid(bbox, cell):
    west, south, east, north = np.asarray(bbox) * DEG
    return (math.ceil((north-south)/cell), math.ceil((east-west)/cell)), Affine(cell,0,west,0,-cell,north)


def warp(path, shape, transform, method=Resampling.average):
    result = np.full(shape, np.nan, dtype="float32")
    with rio.open(path) as src:
        reproject(rio.band(src,1), result, src_nodata=src.nodata, dst_crs=MARS,
                  dst_transform=transform, dst_nodata=np.nan, resampling=method,
                  num_threads=2, warp_mem_limit=100)
    return result


def tif(path, values, transform, nodata, categorical=False, **tags):
    with rio.open(path, "w", driver="GTiff", width=values.shape[1], height=values.shape[0],
                  count=1, dtype=values.dtype, crs=MARS, transform=transform, nodata=nodata,
                  tiled=True, blockxsize=256, blockysize=256, compress="deflate", BIGTIFF="NO") as ds:
        ds.write(values, 1)
        ds.update_tags(**tags)
    # In read-only mode GDAL creates an external overview file readable by Desktop.
    from ctypes import CDLL, c_char_p, c_void_p, c_int, POINTER
    import os
    from ctypes.util import find_library
    from pathlib import Path as P
    import rasterio
    root = P(rasterio.__file__).resolve().parent
    candidates = [p for d in (root.parent/"rasterio.libs", root/".libs") for p in d.glob("*gdal*") if p.is_file()]
    if candidates:
        lib = CDLL(str(candidates[0]))
    else:
        import sys
        windows_dlls = list((P(sys.prefix)/"Library/bin").glob("gdal*.dll"))
        lib = CDLL(str(windows_dlls[0]) if windows_dlls else find_library("gdal"))
    lib.GDALAllRegister()
    lib.CPLSetConfigOption.argtypes = [c_char_p,c_char_p]
    lib.CPLSetConfigOption(b"COMPRESS_OVERVIEW",b"DEFLATE")
    lib.GDALOpen.argtypes = [c_char_p,c_int]
    lib.GDALOpen.restype = c_void_p
    lib.GDALBuildOverviews.argtypes = [c_void_p,c_char_p,c_int,POINTER(c_int),c_int,POINTER(c_int),c_void_p,c_void_p]
    lib.GDALClose.argtypes = [c_void_p]
    handle = lib.GDALOpen(os.fsencode(path),0)
    if not handle:
        raise RuntimeError(f"GDAL cannot reopen {path}")
    levels = [i for i in (2,4,8,16) if min(values.shape)//i >= 1]
    try:
        method=b"NEAREST" if categorical else b"AVERAGE"
        if levels and lib.GDALBuildOverviews(handle,method,len(levels),(c_int*len(levels))(*levels),0,None,None,None):
            raise RuntimeError(f"Overview build failed: {path}")
    finally:
        lib.GDALClose(handle)
    path.with_suffix(".prj").write_text(WKT+"\n", encoding="ascii")


def heights(values):
    return np.rint(np.where(np.isfinite(values), values, VOID)).astype("int16")


def hillshade(z, tr):
    # North is opposite the direction of increasing raster row number.
    with np.errstate(invalid="ignore",divide="ignore"):
        south, east = np.gradient(z.astype("float32"), -tr.e, tr.a)
        lat = (tr.f + (np.arange(z.shape[0])+.5)*tr.e)/R
        east /= np.maximum(np.cos(lat[:,None]), 1e-5)
        light = (.5*east + .5*south + math.sqrt(.5))/np.sqrt(1+east**2+south**2)
    return np.where(np.isfinite(z) & np.isfinite(light),
                    1+np.rint(254*np.clip(light,0,1)),0).astype("uint8")


def shapefile(path, geometry, fields, records):
    with fiona.open(path, "w", driver="ESRI Shapefile", schema={"geometry":geometry,"properties":fields},
                    crs_wkt=WKT, encoding="UTF-8") as out:
        out.writerecords({"geometry":mapping(geom),"properties":attr} for geom,attr in records)
    path.with_suffix(".prj").write_text(WKT+"\n",encoding="ascii")
