# 富士北麓 · 数据与素材许可

本作是独立的驾驶游戏。路线取自现实地区，车道、路肩、信号相位、停车区域、隧道、建筑外观、店铺、列车和天气均经艺术处理。游戏地图只能用于游戏。

## 原创内容及原作素材

APEX V 的原创代码与新增的程序、美术脚本及原创模型沿用工程根部的 MIT 许可。Third-party material retains its own terms. 详见根目录的 `LICENSE`、`素材来源.txt`、`source/three-LICENSE.txt`。引擎、轮胎、气流、雨水、铁路与会车声由本地 Web Audio 程序合成。

## 路网、建筑、铁道道口、湖泊轮廓

© OpenStreetMap contributors. [Copyright and attribution](https://www.openstreetmap.org/copyright) · [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

通过 [Overpass API](https://overpass-api.de/api/interpreter) 提取的 OSM 快照时间为 2026-12-27 05:28–05:36 UTC，具体时间见原始 JSON 的 osm3s.timestamp_osm_base。原始查询及采集记录另存于开发档案。修改包括挑选连通图、裁剪、坐标投影、平滑、重采样、建筑近似和停车区对齐。

与游戏捆绑的衍生数据库 `travel/assets/terrain/plan.gz` 按 ODbL 1.0 共享。它是可单独提取的 gzip 压缩 UTF-8 JSON。解压后 origin、scale 表示原点和每度米数。edges[].plan 与 water[].rings[] 各自从 (0,0) 起，以厘米为单位交替写入 x、z 增量，东和南为正。blocks 记录米制建筑中心、尺寸、方位等。读取实现见 `travel/src/region.js`。此数据库随便携包一起提供。

## 高程和道路纵断面

[Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) · N35E138 与相邻 N35E139 西侧。随附 [WorldDEM-30 授权文件](License-COPDEM-30.pdf)。高程独立保存，地形格网与道路纵断面经重投影、插值、地表平滑和量化。

原始数据的声明

© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

经处理数据的声明

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## 地表分类、山体纹理及雪线

[ESA WorldCover](https://esa-worldcover.org/en/data-access) · Zanaga, D. et al., 2022. [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221). N33E138 按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。重投影至游戏坐标，采样为覆盖类型、地貌颜色、近远植被和制图底图。

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.

Contains modified Copernicus Sentinel data (2023).

[Sentinel-2 Level-2A COG](https://registry.opendata.aws/sentinel-2-l2a-cogs/) 采用 2023-12-08 的 S2B_54STE 与 S2B_54SUE 影像窗口，用于估计积雪与局部地表变化。光照随游戏时刻和天气动态计算。对照照片只用于美术参考和验收，游戏不会加载街景或旅游照片。

## 转发与免责声明

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

后续使用者再分发原始或修改后的高程时，同样须遵守随附许可第 6 条的所有要求，保留对应来源标注、免责声明和下游义务。游戏未获相关机构背书。

OSM 衍生数据库随包提供，按 ODbL 1.0 共享。发布地图或截图时请标明 © OpenStreetMap contributors 及 https://www.openstreetmap.org/copyright 。
