"""Independent Dijkstra reference on the original GeoTIFF for the default scenario."""
import heapq
import json
import math
from pathlib import Path

import rasterio

ROOT = Path(__file__).resolve().parents[1]


def check():
    with rasterio.open(ROOT/"output/sample/elev_m.tif") as src:
        z = src.read(1).astype(int).tolist()
        missing = src.nodata
        cell = src.transform.a
        height, width = src.shape
        radius = 3396190
        scales = [cell * math.cos(src.xy(row, 0)[1] / radius) for row in range(height)]
        with (ROOT/"docs/examples/jezero_routes.json").open() as stream:
            features = json.load(stream)["features"]
        paths = [[src.index(x, y) for x, y in f["geometry"]["paths"][0]] for f in features]

    def edge(a, b, weight):
        y, x = a
        j, i = b
        if not (0 <= i < width and 0 <= j < height) or missing in (z[j][i],z[y][x]):
            return math.inf
        if abs(i-x) > 1 or abs(j-y) > 1 or a == b:
            return math.inf
        if i != x and j != y and missing in (z[j][x],z[y][i]):
            return math.inf
        d = math.hypot((i-x)*(scales[j]+scales[y])/2, (j-y)*cell)
        angle = math.degrees(math.atan2(abs(z[j][i]-z[y][x]),d))
        if angle > 12:
            return math.inf
        return d * (1 + weight*(angle/10)**2)

    def reference(weight):
        start, end = (352,552), (237,363)
        queue = [(0.,start)]
        distance = {start:0.}
        while queue:
            cost, point = heapq.heappop(queue)
            if point == end:
                return cost
            if cost != distance[point]:
                continue
            y, x = point
            for row in range(y-1,y+2):
                for col in range(x-1,x+2):
                    dest = row, col
                    if distance.get(dest,math.inf) <= cost:
                        continue
                    candidate = cost + edge(point,dest,weight)
                    if candidate < distance.get(dest,math.inf):
                        distance[dest] = candidate
                        heapq.heappush(queue,(candidate,dest))
        raise AssertionError("Default scene disconnected")

    for path, weight in zip(paths,[0,5],strict=True):
        assert path[0] == (352,552) and path[-1] == (237,363)
        observed = sum(edge(a,b,weight) for a,b in zip(path,path[1:]))
        expected = reference(weight)
        print(f"weight={weight}: A* {observed:.6f}, Dijkstra {expected:.6f}")
        assert abs(observed-expected)<1e-5


if __name__=="__main__":
    check()
