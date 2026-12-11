# -*- coding: ascii -*-
"""Run with ArcGIS Desktop 10.8 Python 2.7 on a sample directory."""
from __future__ import print_function
import arcpy
import os
import sys
import json
import glob

folder = os.path.abspath(sys.argv[1])
report_path = os.path.abspath(sys.argv[2])
image_path = os.path.abspath(sys.argv[3]) if len(sys.argv)>3 else None
report = {"version": arcpy.GetInstallInfo()["Version"], "layers": {}}
for path in sorted(glob.glob(os.path.join(folder, "*.tif")) + glob.glob(os.path.join(folder, "*.shp"))):
    desc = arcpy.Describe(path)
    sr = desc.spatialReference
    if sr.type != "Projected" or abs(sr.GCS.semiMajorAxis-3396190) > 0.01:
        raise ValueError("Invalid Mars CRS: " + path)
    item = {"crs":sr.name, "radius_m":sr.GCS.semiMajorAxis}
    if path.endswith(".shp"):
        item["features"] = int(arcpy.GetCount_management(path).getOutput(0))
        item["geometry"] = desc.shapeType
    else:
        item["columns"] = int(arcpy.GetRasterProperties_management(path, "COLUMNCOUNT").getOutput(0))
        item["rows"] = int(arcpy.GetRasterProperties_management(path, "ROWCOUNT").getOutput(0))
    report["layers"][os.path.basename(path)] = item
if not report["layers"]:
    raise ValueError("No layers found in " + folder)
if image_path:
    # Export a data-frame view through the ArcMap renderer; no desktop UI needed.
    template=os.path.join(arcpy.GetInstallInfo()["InstallDir"],"Templates","ExportWebMapTemplates","A4 Landscape.mxd")
    import tempfile
    import shutil
    tempdir=tempfile.mkdtemp(prefix="mars_gis_")
    saved=os.path.join(tempdir,"jezero.mxd")
    shutil.copyfile(template,saved)
    mxd=arcpy.mapping.MapDocument(saved)
    frame=arcpy.mapping.ListDataFrames(mxd)[0]
    for layer in arcpy.mapping.ListLayers(mxd,"",frame):
        arcpy.mapping.RemoveLayer(frame,layer)
    frame.spatialReference=arcpy.Describe(os.path.join(folder,"elev_m.tif")).spatialReference
    layers=[]
    for fn in ("ctx_dn.tif","hillshade.tif","contour200.shp"):
        p=os.path.join(folder,fn)
        layer=arcpy.mapping.Layer(p)
        arcpy.mapping.AddLayer(frame,layer,"TOP")
        layers.append(layer)
    frame.extent=arcpy.Describe(os.path.join(folder,"ctx_dn.tif")).extent
    mxd.activeView=frame.name
    mxd.save()
    try:
        native_image=os.path.join(tempdir,"map.png")
        arcpy.mapping.ExportToPNG(mxd,native_image,frame,1000,830,120)
        shutil.copyfile(native_image,image_path)
    finally:
        del mxd
        shutil.rmtree(tempdir,ignore_errors=True)
    report["rendered_layers"]=["ctx_dn.tif","hillshade.tif","contour200.shp"]
with open(report_path, "w") as fp:
    json.dump(report, fp, indent=2, sort_keys=True)
print("ArcGIS Desktop", report["version"], len(report["layers"]), "layers")
