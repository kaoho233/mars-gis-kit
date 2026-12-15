# Mars GIS Kit

**Chiji — Jezero traverse lab** runs two A* searches on the measured elevation grid. Pick endpoints, compare slope exposure, inspect a linked terrain profile and use GeoScene to measure corridor overlap. This is a terrain teaching model. [Launch the app](https://kaoho233.github.io/mars-gis-kit/) · [Deployment](docs/deploy.md) · [中文说明](README.zh-CN.md)

[Download the offline lab and materials](https://github.com/kaoho233/mars-gis-kit/releases/tag/v0.4.0) or run `python scripts/standalone.py` to build `Chiji.html` locally. [Open the 7° experiment](https://kaoho233.github.io/mars-gis-kit/#j1=313832,211293,7,5,1,0,1,300,1000) and compare the minimum feasible slope cap with eight scenarios. Shared links reproduce grid endpoints, weights, layers and decision criteria. Offline corridor estimates can be compared with GeoScene at the same buffer radius.

[Explore 3D terrain](https://kaoho233.github.io/mars-gis-kit/?view=terrain) or [solve with a 300 m detour allowance](https://kaoho233.github.io/mars-gis-kit/?view=budget). At a 12° limit the budget route spends 80 m on grades ≥5°, compared with 173 m for the slope-weighted path. Its peak grade rises from 7.1° to 11.3°. Inspect the profile, change vertical exaggeration or export all three projected lines together.

![Jezero relief](docs/images/relief.jpg)

![Jezero traverse lab](docs/images/atlas.png)

Explore the Perseverance landing region in ArcMap 10.8 or assemble a global topographic map from 72 MOLA tiles. The repository includes the ready-to-open Jezero layers, source checksums and the Python pipeline. [中文说明](README.zh-CN.md) · [Download GIS packages](https://github.com/kaoho233/mars-gis-kit/releases/tag/v0.1.0)

![Jezero terrain map](output/sample/jezero.png)

## Open a map

Extract the Jezero ZIP into one folder. In ArcMap, use **Add Data** to add `ctx_dn.tif`, `hillshade.tif` and `contour200.shp`. Draw the contours above the hillshade and the hillshade above the CTX image. The HiRISE stereo footprint covers part of the image. Heights are metres relative to the MOLA areoid. [Layer styling and troubleshooting](docs/arcmap_notes.md)

| Product | Coverage and scale |
|---|---|
| Jezero | 77.1–77.7°E, 18.2–18.7°N. HiRISE elevation and CTX imagery on a 40 m grid. Contour intervals of 50 and 200 m. |
| Regional interpretation | MOLA elevation zones, SIM3292 geology at 1:20,000,000 and native-scale TES bolometric albedo. Geologic contacts retain the uncertainty of the global source map. |
| Global tiles | Six latitude-band ZIPs. Each has twelve 30° tiles with 128 pixels per degree, about 463 m at the equator. Each tile includes elevation, hillshade, elevation zone codes and 1,000 m contours. |
| Global overview | 4 pixels per degree for elevation, hillshade, zone polygons and 1,000 m contours. TES albedo is supplied at 8 pixels per degree. |

![MOLA global relief and contours](docs/images/global.png)

## Rebuild

Use Python 3.12, pip and curl. GNU Make is optional. From the repository root, in a fresh Python environment:

```sh
python -m pip install -r requirements.txt
python scripts/00_download.py --region jezero --dry-run
make all REGION=jezero
```

On Windows use `python scripts/build.py --region jezero` without Make. Outputs go to `build/jezero`. The first regional build downloads about 6.6 GB. Allow at least 12 GB of working space. Opening the bundled sample requires no source downloads. To reproduce the global products and check them against the original:

```sh
python scripts/build.py --region global
python scripts/check_global.py build/global .cache/mola.tif
python scripts/check_sample.py build/jezero
python -m unittest discover -s tests -v
```

Use `--overview-only` with the global command for a smaller output. Set `--cache` and `--out` to select other directories. Use a fresh output folder after changing a configuration. [Processing, sources and limits](docs/data_sources.md) · [Coordinate system](docs/crs.md) · [Validation results](docs/validation.md)

The code uses the MIT license. Documentation uses CC BY 4.0. Contributors dedicate their own derived-data rights under CC0. The upstream products retain their terms. For CTX imagery credit NASA/JPL/MSSS/The Murray Lab. [Attribution](NOTICE) · [Citation](CITATION.cff)
