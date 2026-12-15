# -*- coding: utf-8 -*-
"""ArcGIS Desktop 10.8 toolbox for exported Jezero route comparisons."""
import arcpy
import json
import os

class Toolbox(object):
    def __init__(self):
        self.label = "Jezero Traverse"
        self.alias = "jezero"
        self.tools = [ImportRoutes]

class ImportRoutes(object):
    def __init__(self):
        self.label = "Import Mars routes"
        self.description = "Convert the exported routes to a Mars EQC line layer."
        self.canRunInBackground = False

    def getParameterInfo(self):
        source = arcpy.Parameter(displayName="Route JSON", name="source", datatype="DEFile",
                                 parameterType="Required", direction="Input")
        source.filter.list = ["json"]
        output = arcpy.Parameter(displayName="New line feature class", name="output",
                                 datatype="DEFeatureClass", parameterType="Required", direction="Output")
        return [source, output]

    def execute(self, parameters, messages):
        src, dest = [p.valueAsText for p in parameters]
        with open(src,"rb") as fp:
            data = json.load(fp)
        reference = arcpy.SpatialReference()
        reference.loadFromString(data["spatialReference"]["wkt"])
        if reference.type != "Projected" or abs(reference.GCS.semiMajorAxis-3396190) > .01:
            raise ValueError("Expected the Mars EQC sphere")
        if arcpy.Exists(dest):
            raise ValueError("Select a new output path")
        fields = ["mode_id","dist_m","gain_m","peak_deg","steep_m","limit_deg","weight"]
        if len(data["features"]) == 3:
            fields.append("budget_m")
        geometries = []
        for feature in data["features"]:
            vertices = feature["geometry"]["paths"][0]
            if len(vertices)<2:
                raise ValueError("A route needs at least two vertices")
            points = arcpy.Array([arcpy.Point(x,y) for x,y in vertices])
            geometries.append([arcpy.Polyline(points,reference)]+[float(feature["attributes"][k]) for k in fields])
        if len(geometries) not in (2,3):
            raise ValueError("Expected two or three routes")
        arcpy.CreateFeatureclass_management(os.path.dirname(dest),os.path.basename(dest),"POLYLINE",
                                            spatial_reference=reference)
        try:
            for field in fields:
                arcpy.AddField_management(dest,field,"DOUBLE")
            with arcpy.da.InsertCursor(dest,["SHAPE@"]+fields) as cursor:
                for row in geometries:
                    cursor.insertRow(row)
        except Exception:
            arcpy.Delete_management(dest)
            raise
        messages.addMessage("Imported routes with Mars EQC coordinates.")
