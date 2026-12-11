from pathlib import Path
import zipfile
import fiona
from shapely.geometry import box, shape
from shapely import affinity, make_valid
from utils import DEG, shapefile
from vectors import parts


def geology(archive, out, bbox):
    mask = box(*bbox)
    layers = [
        ("Geology","units","Polygon",{"unit":"Unit","unitdesc":"UnitDesc"}),
        ("Contacts","contacts","LineString",{"con_type":"ConType"}),
        ("Structure","structure","LineString",{"morphology":"Morphology","origin":"Origin","interpret":"Interpreta"})]
    with zipfile.ZipFile(archive) as z:
        names = z.namelist()
    for name,target,kind,fields in layers:
        member = next(n for n in names if n.endswith(f"/SIM3292_Global_{name}.shp"))
        uri = f"zip://{archive.resolve().as_posix()}!{member}"
        with fiona.open(uri) as src:
            if not src.crs.is_geographic or "3396190" not in src.crs_wkt:
                raise ValueError(f"Unexpected SIM3292 coordinates in {member}")
            def records():
                for feat in src.filter(bbox=bbox):
                    clipped = make_valid(shape(feat.geometry)).intersection(mask)
                    attr = {k:feat.properties[v] for k,v in fields.items()}
                    for g in parts(clipped,kind):
                        yield affinity.scale(g,xfact=DEG,yfact=DEG,origin=(0,0)),attr
            shapefile(out/f"{target}.shp",kind,{k:"str:80" for k in fields},records())
