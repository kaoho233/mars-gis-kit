# Validation

ArcGIS Desktop 10.8 opened all ten regional layers and reported the custom projected CRS and a sphere radius of 3,396,190 m for each. The ArcMap renderer exported an overlay of CTX imagery, hillshade and 200 m contours. [ArcMap layer report](arcmap.json) · [ArcMap export](images/arcmap_overlay.png)

The global validation compares four pixels in each of the 72 delivered elevation tiles with the source MOLA DEM and checks tile extents, pyramids, dimensions and file sizes. All 288 sampled elevations matched. The native tile contours contain 180,304 line segments. The overview polygons cover 144,941,857.186768 km² against a theoretical 144,941,857.186808 km² on the project sphere. [Global tile report](global_checks.json)

| Supplied check point | MOLA pixel elevation | Requested reference | Difference |
|---|---:|---:|---:|
| Olympus Mons, 226.2°E, 18.65°N | +20,012 m | +21,900 m | −1,888 m |
| Hellas Planitia, 70.5°E, 42.4°S | −6,035 m | −7,200 m | +1,165 m |

Both supplied reference checks exceed the requested 200 m tolerance. The source raster matches the publisher's MD5 (`e7920a303f46707d57fe72eab5f6b1aa`). These are pixel readings at the specified coordinates. An areal extremum requires a separately defined search footprint. [Global measurements](global_validation.json)

The Jezero build has 191,206 valid HiRISE cells out of 659,490 target cells. Elevation over the valid footprint spans −2,664.52 to −1,642.70 m before integer rounding. All ten regional layers passed the open-source format checks. The SIM3292 clip produced two unit polygons, one contact and zero structure lines. [Regional measurements](../output/sample/validation.json)
