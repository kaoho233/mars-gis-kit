# Coordinate reference

The custom projected CRS uses a sphere of radius 3,396,190 m, a zero prime meridian, east longitude, planetocentric latitude and metres. Standard parallel, origin latitude, central meridian and false offsets are zero. The projected grid uses x = Rλ and y = Rφ with angles in radians. The global product places east longitudes 0–360° in increasing x. Use the supplied projection file when importing into desktop GIS. [ESRI WKT](../config/mars_eqc.prj)

```text
+proj=eqc +lat_ts=0 +lat_0=0 +lon_0=0 +x_0=0 +y_0=0 +R=3396190 +units=m +no_defs +type=crs
```

The MOLA raster has 46,080 columns and 23,040 rows. The supplied GeoTIFF geotransform gives 463.09354 m per pixel. For global tiles the build preserves the original sample sequence and assigns the exact 128 pixels/degree grid (463.08357 m). The longitude origin is shifted by half the source width. The maximum grid-edge adjustment at 180° is under half one native pixel. The TES raster uses radius 3,396,000 m. Regional TES data are warped from their source CRS. The global overview maps the full TES grid to 8 pixels per degree on the delivery sphere.

Global polygon areas use spherical surface area evaluated along the polygon edges on this grid. The full sphere area is 144,941,857.19 km². East–west ground scale on the cylindrical map decreases with the cosine of latitude. Scale bars on preview maps identify their reference latitude.
