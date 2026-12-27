# APEX · 驾驶与世界旅行

离线运行的 Three.js 驾驶游戏。下载下表的游戏附件，完整解压，双击 `启动游戏.cmd`。macOS 和 Linux 可用支持 WebGL 2 的 Chrome 打开包内 HTML。GitHub 自动生成的 Source code 是开发文件。

|版本|内容|下载|
|---|---|---|
|世界旅行 · 富士北麓光影版|保留富士路网，改善车漆反射、路肩草木和山地光照|[v5.1.1](https://github.com/kbob3687-hub/APEX--/releases/tag/v5.1.1)|
|世界旅行 · 富士北麓|日本左侧通行、导航、景点和相册|[v5.1.0](https://github.com/kbob3687-hub/APEX--/releases/tag/v5.1.0)|
|APEX V · 城市与海岸|四款车、城市车流、车库和驾驶舱|[coast-v5.0.0](https://github.com/kbob3687-hub/APEX--/releases/tag/coast-v5.0.0)|
|APEX IV · 暮色海岸|原版海岸、漂移、计时与动态天气|[v4.0.0](https://github.com/kbob3687-hub/APEX--/releases/tag/v4.0.0)|

## 版本维护

[打包、草稿发布与回下载验证](tools/release/README.md) · [全部发行版](https://github.com/kbob3687-hub/APEX--/releases)

## 本地构建

需要 Node.js 22 或 24 及 npm。在根目录依次执行 `npm ci`、`npm test` 和 `npm run build`，生成 `APEX.html`。`npm run build:hd` 使用高清资产。键盘 W 加速，S 制动，A 和 D 转向，空格手刹，P 拍照。更多操作见 [上路指南](上路指南.txt)。

世界旅行作为独立地图发布。执行 `node travel/build.mjs` 生成 `Fuji.html`，用 `启动 世界旅行.cmd` 进入。地图含 [OpenStreetMap](https://www.openstreetmap.org/copyright) 数据，© OpenStreetMap contributors，衍生数据库采用 ODbL 1.0。高程、遥感与地表分类见 [数据声明](travel/NOTICE.md)。

## 工程与许可

[原创代码 MIT](LICENSE) · [Three.js MIT](source/three-LICENSE.txt) · [美术来源](素材来源.txt) · [版本溯源](VERSIONS.md)

公开树保留游戏源码、运行资产、构建输入与回归测试。原始 Blender 母版、采集数据和大批测试记录另存开发档案。历史目录中保留了部分 IV 的源资产与验收资料。首次开源时已存在的成品保留在 Git 历史中，后续成品只发布到 Releases。
