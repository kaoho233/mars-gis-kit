# 火星 GIS 数据包

## 赤迹 · 杰泽罗路径推演

[打开在线应用](https://kaoho233.github.io/mars-gis-kit/)　[部署和复核](docs/deploy.md)　[演示与下载](https://github.com/kaoho233/mars-gis-kit/releases/tag/v0.4.0)

在 40 米高程网格上设置起终点，对照距离优先与缓坡优先路线。切换坡度图，移动鼠标查看沿线剖面，或在 GeoScene 中对两条路线建立不同宽度的走廊并计算交并比。用于行星地貌教学，结果取决于 DEM 分辨率、坡角上限和代价函数。

[进入三维漫游](https://kaoho233.github.io/mars-gis-kit/?view=terrain)　[复算 300 米绕行预算](https://kaoho233.github.io/mars-gis-kit/?view=budget)

在相同的 12° 上限下，三种目标会产生不同路线。预算方案把坡角达到 5° 的路程压缩到 80 米，最大行进坡角却高于缓坡方案。三种目标分别适合讨论距离、坡度惩罚和陡段累计长度。

| 方案 | 水平距离 | ≥5° 路程 | 最大行进坡角 | 爬升 |
|---|---:|---:|---:|---:|
| 距离优先 | 9,146 m | 1,447 m | 11.9° | 291 m |
| 缓坡优先，权重 5 | 9,420 m | 173 m | 7.1° | 203 m |
| 预算选线，最多绕行 300 m | 9,443 m | 80 m | 11.3° | 230 m |

![真实高程网格上的三种方案](docs/images/relief.jpg)

**课堂实验**　[打开 7° 情景](https://kaoho233.github.io/mars-gis-kit/#j1=313832,211293,7,5,1,0,1,300,1000)，点击“坡角敏感性”。如果绕行不超过 300 米且坡角达到 5° 的路段至少减少 1,000 米，哪些上限下的缓坡候选方案能达标？改动两项条件后，可用“分享实验”让同学独立复算。

断网演示可直接打开发布包的 `Chiji.html`。也可以在项目根目录运行 `python scripts/standalone.py` 构建。离线走廊面积使用扫描线估算，联网时可在“走廊分析”中切换到 GeoScene 复核。导出对照图同时保留当前地图、两条剖面、坐标和指标。

![赤迹应用界面](docs/images/atlas.png)

这个项目提供两套可在 ArcMap 10.8 中使用的数据：一套是毅力号着陆区 Jezero 的区域图层，另一套是覆盖火星全球的 MOLA 地形分片。[下载 v0.1.0](https://github.com/kaoho233/mars-gis-kit/releases/tag/v0.1.0) · [English](README.md)

![Jezero 区域地形图](output/sample/jezero.png)

## 打开 Jezero 样例

下载并解压 `jezero_arcmap.zip`，也可以直接使用仓库的 `output/sample`。在 ArcMap 的「添加数据」中加载以下文件，把等高线放在最上面。保留同目录的投影、金字塔及 Shapefile 配套文件。

| 文件 | 用途 |
|---|---|
| `ctx_dn.tif` | 覆盖 77.1–77.7°E、18.2–18.7°N 的 CTX 影像底图，输出网格 40 米。 |
| `elev_m.tif`、`hillshade.tif` | HiRISE 高程及西北光照晕渲。立体测图范围以外保留 NoData。 |
| `contour50.shp`、`contour200.shp` | 分别用于局部和区域制图，`elev_m` 表示相对 MOLA areoid 的高程米数。 |
| `terrain_zones.shp` | 按 MOLA 高程划分低地、过渡带和高地。Jezero 样例区归入低地。 |
| `units.shp`、`contacts.shp`、`structure.shp` | SIM3292 地质单元、接触线和构造线。该范围与原图两个地质单元相交，构造线图层为空。 |
| `albedo_x1e4.tif` | TES 总辐射反照率。有效像元值除以 10,000 得到无量纲反照率。原始网格约 7.4 公里。 |

## 打开全球数据

先下载 `global_overview.zip` 快速浏览。需要详细地形时，按纬带下载相应 ZIP，每个纬带包含 12 幅经差 30° 的图块。目录名中的经度为西边界，纬度为北边界。全球原生格网为每度 128 像元，赤道处约 463 米。概览降采样至每度 4 像元，适合全球出图。各图块包括原生高程、晕渲、地形区代码和 1000 米等高线。

![火星全球地形图](docs/images/global.png)

## 从原始数据复现

准备 Python 3.12 和 curl。在仓库根目录运行以下命令：

```sh
python -m pip install -r requirements.txt
python scripts/00_download.py --region jezero --dry-run
python scripts/build.py --region jezero
python scripts/check_sample.py build/jezero
```

安装 GNU Make 后也可使用 `make all REGION=jezero`。首次区域构建下载约 6.6 GB，建议预留至少 12 GB 临时空间。下载用时取决于网络。现成样例可以离线打开。全球处理和验收命令如下：

```sh
python scripts/build.py --region global
python scripts/check_global.py build/global .cache/mola.tif
python -m unittest discover -s tests -v
```

原始输入放在 `.cache`，结果写入 `build`。支持指定 `--cache` 和 `--out`。修改区域或分辨率后请选用新的输出目录。[ArcMap 操作](docs/arcmap_notes.md) · [投影说明](docs/crs.md) · [数据来源与处理](docs/data_sources.md) · [验收结果](docs/validation.md)

代码采用 MIT 许可，文档采用 CC BY 4.0。贡献者对原创衍生数据享有的权利采用 CC0。使用 CTX 底图时请注明 NASA/JPL/MSSS/The Murray Lab，其他原始数据的引用要求见 [NOTICE](NOTICE)。
