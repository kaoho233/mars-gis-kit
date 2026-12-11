# ArcMap 10.8

1. 解压整个数据包到简短的 ASCII 路径，例如 `C:\mars\jezero`。用“添加数据”加载 TIFF 或 SHP。
2. 在空白数据框中先加载 `ctx_dn.tif`，再加载 `hillshade.tif` 和 `contour200.shp`。对影像使用灰度拉伸。晕渲设置适度透明，保留底图纹理。
3. 在等高线属性的“符号系统 → 类别 → 唯一值”选择 `is_index`。普通线设 0.3 磅，值为 1 的计曲线设 1 磅。按 `elev_m` 标注。地形分区按 `zone` 分类，地质单元按 `unit` 分类。
4. 在数据框属性中查看投影名称、米制单位和球半径。ArcMap 可将赤道标准纬线的栅格投影显示为 Plate Carrée。Shapefile 可显示为 Equidistant Cylindrical。两者在此球体和参数下有相同的平面坐标。
5. 图层丢失坐标系时，在 ArcToolbox 的 Data Management → Projections and Transformations → Define Projection 中从包内的同名 `.prj` 导入。此操作只适用于坐标值已采用本包投影的数据。外部数据应先查明其源投影，再进行 Project 或 Project Raster。
6. 发现偏移时核对天体、中央经线、标准纬线和经度范围。图层显示空白时使用 Zoom To Layer，检查显示比例尺、NoData 和影像覆盖范围。全球极区存在明显的等距圆柱投影形变。

在安装了许可的 ArcGIS Desktop 10.8 的机器上，可用其 Python 2.7 运行以下脚本检查实际读取情况。最后一个参数用于导出数据框叠加图。

```text
C:\Python27\ArcGIS10.8\python.exe scripts\arcmap_check.py output\sample arcmap.json jezero_overlay.png
```

数据包的处理工具使用独立的 Python 3.12 环境。保留 Shapefile 的 .shp、.dbf、.shx、.prj 和 .cpg 文件，以及栅格的 .tif.ovr 金字塔。
