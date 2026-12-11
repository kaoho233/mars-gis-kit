# Sources and processing

Every input filename, upstream URL, version, acquisition date, byte length and locally calculated SHA-256 is in the [source manifest](../data/sources.csv). Sources are downloaded independently of Git. The downloader verifies both newly downloaded and cached files.

| Input | Use and provenance |
|---|---|
| MGS MOLA MEGDR | Native 128 pixels/degree altimetry grid. Global elevation, hillshade, contours and zones. [USGS MOLA DEM](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_dem_463m) |
| HiRISE TRN DTM | USGS Mars 2020 stereo elevation model, 1 m input. Average resampling to the regional 40 m grid. Integer elevations are rounded to metres. [USGS HiRISE DTM](https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_hirise_dtm_mosaic) |
| Global CTX Mosaic V01 | Tile E076_N16, 5 m input. A single tile covers the full regional box. The regional image averages source pixels. Credit NASA/JPL/MSSS/The Murray Lab. [Murray Lab product and terms](https://murray-lab.caltech.edu/CTX/) |
| SIM3292 | Tanaka et al. (2014). Clip the issued map units, contacts and structures at source scale 1:20,000,000. Preserve unit codes and descriptions, repair invalid geometry and store in the common projected CRS. [USGS geologic map](https://pubs.usgs.gov/sim/3292/) |
| TES bolometric albedo | Native 8 pixels per degree. Output stores albedo × 10,000 in UInt16, with 65535 reserved for NoData. [USGS TES albedo](https://astrogeology.usgs.gov/search/map/mars_mgs_tes_global_bolometric_albedo_map_7410m) |

Hillshade uses the surface normal, a 315° light azimuth and a 45° altitude. East–west gradients account for latitude. The contour algorithm interpolates between neighboring grid-cell centers and simplifies the resulting lines by 0.3 output cell. Every fifth interval is an index contour. Tile contours are generated with a one-pixel margin and clipped to the tile footprint.

MOLA elevations below −2,000 m are lowland. Values from −2,000 to +1,000 m inclusive are transition, and higher cells are highland. The native zone raster uses codes 1, 2 and 3 respectively. Zone polygons use the regional MOLA grid or the 4 pixels/degree global overview. Fragments below 100 km² are merged with the adjacent polygon sharing the longest boundary. A polygon without a neighbor remains isolated. These elevation bands describe topography. SIM3292 supplies geologic interpretation.

Surface temperature varies with season and local solar time. The package supplies TES albedo as a surface property. The specified source manifest has no quantitative thermal-inertia product. Thermal inertia and temperature bands are omitted. The daytime THEMIS visual mosaic has stretched pixel values and is unsuitable for deriving calibrated temperatures.

Use the landing region for overlay and map-making exercises. HiRISE stereo coverage is partial, and SIM3292 polygons have far less spatial detail than the images. For citations, include the upstream publications alongside the software citation. [Project attribution](../NOTICE)
