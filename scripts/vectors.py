import math
import heapq
from collections import defaultdict
import contourpy
import numpy as np
from rasterio.features import shapes
from shapely import STRtree, make_valid, union_all
from shapely.geometry import LineString, Polygon, shape
from utils import R, shapefile


def contour_records(z, tr, interval, clip=None):
    x = tr.c + (np.arange(z.shape[1])+.5)*tr.a
    y = tr.f + (np.arange(z.shape[0])+.5)*tr.e
    gen = contourpy.contour_generator(x=x,y=y,z=np.ma.masked_invalid(z),corner_mask=False)
    lower = math.ceil(np.nanmin(z)/interval)
    upper = math.floor(np.nanmax(z)/interval)
    for n in range(lower,upper+1):
        for points in gen.lines(n*interval):
            geom = LineString(points).simplify(abs(tr.a)*.3)
            if clip is not None:
                geom = geom.intersection(clip)
            for line in parts(geom, "LineString"):
                if line.length:
                    yield line, {"elev_m":n*interval,"is_index":int(n%5==0)}


def contours(path,z,tr,interval,clip=None):
    shapefile(path,"LineString",{"elev_m":"int","is_index":"int:1"},contour_records(z,tr,interval,clip))


def parts(geom, kind):
    if not geom.is_empty:
        if geom.geom_type == kind:
            yield geom
        elif hasattr(geom,"geoms"):
            for child in geom.geoms:
                yield from parts(child,kind)


def area_km2(poly):
    # Exact integral over straight lines in the cylindrical map plane.
    def ring_area(ring):
        xy = np.asarray(ring.coords)
        lat = xy[:,1]/R
        mean_sin = np.sin((lat[1:]+lat[:-1])/2)*np.sinc(np.diff(lat)/(2*np.pi))
        return abs(R*np.dot(np.diff(xy[:,0]), mean_sin))/1e6
    return ring_area(poly.exterior) - sum(ring_area(r) for r in poly.interiors)


def classify(z, limits):
    return np.where(~np.isfinite(z), 0, np.where(z<limits[0],1,np.where(z>limits[1],3,2))).astype("uint8")


def zone_records(z,tr,limits,min_area):
    codes = classify(z,limits)
    polygons, labels = [], []
    for geo, label in shapes(codes,mask=codes>0,transform=tr):
        for polygon in parts(make_valid(shape(geo)),"Polygon"):
            polygons.append(polygon)
            labels.append(int(label))
    if not polygons:
        return
    tree = STRtree(polygons)
    areas = {i:area_km2(poly) for i,poly in enumerate(polygons)}
    members = {i:[i] for i in areas}
    edges = defaultdict(dict)
    for i,polygon in enumerate(polygons):
        for j in tree.query(polygon, predicate="intersects"):
            if j <= i:
                continue
            length = polygon.boundary.intersection(polygons[j].boundary).length
            if length:
                edges[i][j] = edges[j][i] = length
    queue = [(a,i) for i,a in areas.items() if a<min_area]
    heapq.heapify(queue)
    while queue:
        size,i = heapq.heappop(queue)
        if areas.get(i)!=size or not edges[i]:
            continue
        j = max(edges[i], key=lambda k:(edges[i][k],areas[k],-k))
        members[j].extend(members.pop(i))
        areas[j] += areas.pop(i)
        for k,length in edges.pop(i).items():
            edges[k].pop(i)
            if k!=j:
                edges[k][j] = edges[j][k] = edges[j].get(k,0)+length
        if areas[j]<min_area:
            heapq.heappush(queue,(areas[j],j))
    by_label = defaultdict(list)
    for root, ids in members.items():
        by_label[labels[root]].extend(polygons[k] for k in ids)
    names = {1:"lowland",2:"transition",3:"highland"}
    for label, group in by_label.items():
        for polygon in parts(union_all(group), "Polygon"):
            yield polygon, {"zone":names[label],"area_km2":area_km2(polygon)}


def zones(path,z,tr,config):
    shapefile(path,"Polygon",{"zone":"str:12","area_km2":"float:18.6"},
              zone_records(z,tr,config["zone_thresholds_m"],config["min_zone_km2"]))
