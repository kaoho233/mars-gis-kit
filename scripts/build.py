"""Build the Jezero regional package or the tiled global MOLA package."""
import argparse
import json
import math
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
import numpy as np
import rasterio as rio
from affine import Affine
from rasterio.warp import Resampling
from shapely.geometry import box
import yaml
from geology import geology
from preview import draw
from utils import ROOT, DEG, R, VOID, warp, grid, tif, heights, hillshade
from vectors import classify, contours, zones


def image_from_archive(archive, shape, tr):
    with zipfile.ZipFile(archive) as z:
        name = next(n for n in z.namelist() if n.lower().endswith("_mosaic.tif"))
        with tempfile.TemporaryDirectory(dir=archive.parent) as tmp:
            path = Path(tmp)/"ctx.tif"
            with z.open(name) as src, path.open("wb") as dst:
                shutil.copyfileobj(src,dst,length=2**20)
            return warp(path,shape,tr)


def albedo_layer(cache,out,bbox):
    cell=DEG/8
    shape,tr=grid(bbox,cell)
    values=warp(cache/"albedo.tif",shape,tr,Resampling.nearest)
    scaled=np.rint(10000*np.where(np.isfinite(values),values,0))
    encoded=np.where(np.isfinite(values),scaled,65535).astype("uint16")
    tif(out/"albedo_x1e4.tif",encoded,tr,65535,physical_value="DN / 10000",source="MGS TES")


def jezero(cache,out,cfg):
    bounds=cfg["bbox"]
    shape,tr=grid(bounds,cfg["cell_m"])
    z=warp(cache/"hirise.tif",shape,tr)
    tif(out/"elev_m.tif",heights(z),tr,VOID,vertical_datum="MOLA areoid",unit="metre")
    tif(out/"hillshade.tif",hillshade(z,tr),tr,0,azimuth="315",altitude="45")
    for interval in cfg["contour_m"]:
        contours(out/f"contour{interval}.shp",z,tr,interval)
    mola_grid,mt=grid(bounds,DEG/128)
    mola=warp(cache/"mola.tif",mola_grid,mt,Resampling.nearest)
    zones(out/"terrain_zones.shp",mola,mt,cfg)
    geology(cache/"sim.zip",out,bounds)
    albedo_layer(cache,out,bounds)
    image=image_from_archive(cache/"ctx.zip",shape,tr)
    # A separate NoData code preserves the source intensity range including zero.
    tif(out/"ctx_dn.tif",np.where(np.isfinite(image),np.rint(image),65535).astype("uint16"),tr,65535,
        source="Murray Lab Global CTX Mosaic V01",unit="mosaic DN")
    draw(out/"jezero.png",z,tr,False,cfg["zone_thresholds_m"],image,out/"terrain_zones.shp")
    return {"dem_valid_pixels":int(np.isfinite(z).sum()),"dem_cells":int(z.size),
            "height_range_m":[float(np.nanmin(z)),float(np.nanmax(z))],"bbox":bounds}


def hemisphere(cache,west,north,cols,rows,ppd,halo=0):
    cell=DEG/ppd
    tr=Affine(cell,0,west*DEG,0,-cell,north*DEG)
    # Request west longitudes on the conventional signed axis, then place them
    # in the positive-east output grid. Warp each half separately at 180 E.
    wrapped=west if west<180 else west-360
    with rio.open(cache/"mola.tif") as src:
        if src.shape!=(23040,46080) or abs(src.bounds.right-180*DEG)>src.transform.a/2:
            raise ValueError("Unexpected MOLA grid")
        from rasterio.windows import Window
        stride=128//ppd
        c=(wrapped+180)*128-halo*stride
        r=(90-north)*128-halo*stride
        w,h=cols+2*halo,rows+2*halo
        window=Window(c,r,w*stride,h*stride)
        values=src.read(1,window=window,out_shape=(h,w),out_dtype="float32",boundless=True,
                        masked=True,resampling=Resampling.average if stride>1 else Resampling.nearest).filled(np.nan)
        if halo and c<0:
            values[:,:halo]=src.read(1,window=Window(src.width-halo,r,halo,h),boundless=True,
                                     masked=True,out_dtype="float32").filled(np.nan)
        if halo and c+w>src.width:
            values[:,-halo:]=src.read(1,window=Window(0,r,halo,h),boundless=True,
                                      masked=True,out_dtype="float32").filled(np.nan)
    return values,tr


def overview(cache,out,cfg):
    ppd=cfg["overview_pixels_per_degree"]
    size=180*ppd
    east,tr=hemisphere(cache,0,90,size,size,ppd)
    west,_=hemisphere(cache,180,90,size,size,ppd)
    z=np.hstack((east,west))
    draw(out/"global.png",z,tr,True,cfg["zone_thresholds_m"])
    zones(out/"terrain_zones.shp",z,tr,cfg)
    contours(out/"contour1000.shp",z,tr,1000)
    tif(out/"elev_m.tif",heights(z),tr,VOID,source="MOLA",overview_ppd=str(ppd))
    tif(out/"hillshade.tif",hillshade(z,tr),tr,0)
    with rio.open(cache/"albedo.tif") as source:
        atlas=source.read(1,masked=True).astype("float32").filled(np.nan)
    atlas=np.roll(atlas,atlas.shape[1]//2,axis=1)
    atlas_tr=Affine(DEG/8,0,0,0,-DEG/8,90*DEG)
    tif(out/"albedo_x1e4.tif",np.where(np.isfinite(atlas),np.rint(atlas*10000),65535).astype("uint16"),
        atlas_tr,65535,physical_value="DN / 10000",source="MGS TES")
    # Compare values at the specified points, preserving discrepancies.
    results={}
    for name,lon,lat,expected in [("Olympus",226.2,18.65,21900),("Hellas",70.5,-42.4,-7200)]:
        tr_point=Affine(DEG/128,0,(lon if lon<180 else lon-360)*DEG-DEG/256,
                        0,-DEG/128,lat*DEG+DEG/256)
        actual=float(warp(cache/"mola.tif",(1,1),tr_point,Resampling.nearest)[0,0])
        results[name]={"lon_e":lon,"lat_n":lat,"measured_m":actual,"reference_m":expected,
                       "within_200m":abs(actual-expected)<200}
    import fiona
    with fiona.open(out/"terrain_zones.shp") as src:
        total=sum(f["properties"]["area_km2"] for f in src)
    sphere=4*math.pi*R**2/1e6
    return {"cells_valid":int(np.isfinite(z).sum()),"zone_area_km2":total,
            "sphere_km2":sphere,"relative_area_error":abs(total/sphere-1),"checkpoints":results}


def global_tiles(cache,out,cfg):
    ppd=cfg["pixels_per_degree"]
    step=cfg["tile_degrees"]
    size=step*ppd
    for north in range(90,-90,-step):
        for west in range(0,360,step):
            tile=out/f"e{west:03d}_n{north:+03d}"
            tile.mkdir(exist_ok=True)
            stamp=tile/"complete.json"
            params={"product_version":2,"pixels_per_degree":ppd,"thresholds_m":cfg["zone_thresholds_m"]}
            if stamp.exists() and json.loads(stamp.read_text()).get("parameters")==params:
                continue
            z,tr=hemisphere(cache,west,north,size,size,ppd,halo=1)
            padded=tr*Affine.translation(-1,-1)
            bounds=rio.transform.array_bounds(size,size,tr)
            tif(tile/"elev_m.tif",heights(z[1:-1,1:-1]),tr,VOID,vertical_datum="MOLA areoid")
            tif(tile/"hillshade.tif",hillshade(z,padded)[1:-1,1:-1],tr,0)
            tif(tile/"zone_code.tif",classify(z[1:-1,1:-1],cfg["zone_thresholds_m"]),tr,0,categorical=True,
                classes="1=lowland, 2=transition, 3=highland")
            contours(tile/"contours.shp",z,padded,1000,clip=box(*bounds))
            stamp.write_text(json.dumps({"bounds_m":bounds,"parameters":params}))
            print(tile.name,flush=True)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--region",choices=["jezero","global"],default="jezero")
    p.add_argument("--cache",type=Path,default=ROOT/".cache")
    p.add_argument("--out",type=Path)
    p.add_argument("--overview-only",action="store_true",help="Only the global 4 ppd overview and validation")
    args=p.parse_args()
    cfg=yaml.safe_load((ROOT/f"config/region_{args.region}.yml").read_text())
    out=args.out or ROOT/"build"/args.region
    out.mkdir(exist_ok=True,parents=True)
    cache=args.cache.resolve()
    subprocess.run([sys.executable,str(ROOT/"scripts/00_download.py"),"--region",args.region,"--cache",str(cache)],check=True)
    if args.region=="jezero":
        report=jezero(cache,out,cfg)
    else:
        report=overview(cache,out,cfg)
        if not args.overview_only:
            global_tiles(cache,out,cfg)
    (out/"validation.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
