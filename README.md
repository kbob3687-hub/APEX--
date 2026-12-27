# APEX · 驾驶与世界旅行

[**下载富士北麓**](https://github.com/kbob3687-hub/APEX--/releases/download/v5.1.1/APEX-v5.1.1.zip)　·　[下载城市与海岸](https://github.com/kbob3687-hub/APEX--/releases/download/coast-v5.0.0/APEX-coast-v5.0.0.zip)　·　[全部发行版](https://github.com/kbob3687-hub/APEX--/releases)

![在三国峠驶向山中湖的实机画面](https://github.com/kbob3687-hub/APEX--/releases/download/v5.1.1/APEX-v5.1.1-drive.png)

从海岸车库出发，沿着山路穿过隧道。或换一张地图，在富士山北麓靠左行驶，停在湖边拍照。海岸和富士北麓可以独立安装。

离线运行的 Three.js 驾驶游戏。下载下表的游戏附件，完整解压，双击 `启动游戏.cmd`。macOS 和 Linux 可用支持 WebGL 2 的 Chrome 打开包内 HTML。GitHub 自动生成的 Source code 是开发文件。

|版本|内容|下载|
|---|---|---|
|世界旅行 · 富士北麓光影版|保留富士路网，改善车漆反射、路肩草木和山地光照|[v5.1.1](https://github.com/kbob3687-hub/APEX--/releases/tag/v5.1.1)|
|世界旅行 · 富士北麓|日本左侧通行、导航、景点和相册|[v5.1.0](https://github.com/kbob3687-hub/APEX--/releases/tag/v5.1.0)|
|APEX V · 城市与海岸|四款车、城市车流、车库和驾驶舱|[coast-v5.0.0](https://github.com/kbob3687-hub/APEX--/releases/tag/coast-v5.0.0)|
|APEX IV · 暮色海岸|原版海岸、漂移、计时与动态天气|[v4.0.0](https://github.com/kbob3687-hub/APEX--/releases/tag/v4.0.0)|

## 下载和验证

1. [光影版 SHA-256](https://github.com/kbob3687-hub/APEX--/releases/download/v5.1.1/APEX-v5.1.1.sha256)。下载所需的 `APEX-版本号.zip` 和同名 `.sha256`，保存在同一文件夹。
2. 在下载目录打开 PowerShell，以光影版为例执行下列命令。出现 `True` 表示 ZIP 的 SHA-256 与清单第一行相同。

```powershell
(Get-FileHash .\APEX-v5.1.1.zip -Algorithm SHA256).Hash -eq (Get-Content .\APEX-v5.1.1.sha256 -First 1).Split(' ')[0]
```

3. 解压到本地目录并启动。第一次运行建议使用均衡档。保存和相册位于本机浏览器，切换浏览器或文件位置前请先导出重要照片。

| 海岸驾驶 | 富士山取景 |
|---|---|
| ![APEX V 海岸](https://github.com/kbob3687-hub/APEX--/releases/download/coast-v5.0.0/APEX-coast-v5.0.0-view.png) | ![富士山摄影界面](https://github.com/kbob3687-hub/APEX--/releases/download/v5.1.1/APEX-v5.1.1-view.png) |

以上为游戏内 1280 × 720 实机截图。富士北麓含 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 数据。

## 版本维护

[打包与发布说明](tools/release/README.md) · [GitHub Actions](https://github.com/kbob3687-hub/APEX--/actions/workflows/release.yml) · [历版校验清单](tools/release/catalog.json)

## 本地构建

需要 Node.js 22 或 24 及 npm。在根目录依次执行 `npm ci`、`npm test` 和 `npm run build`，生成 `APEX.html`。`npm run build:hd` 使用高清资产。键盘 W 加速，S 制动，A 和 D 转向，空格手刹，P 拍照。更多操作见 [上路指南](上路指南.txt)。

世界旅行作为独立地图发布。执行 `node travel/build.mjs` 生成 `Fuji.html`，用 `启动 世界旅行.cmd` 进入。先停稳再按 P 取景，也可按 R 复位到车道并驻车。地图含 [OpenStreetMap](https://www.openstreetmap.org/copyright) 数据，© OpenStreetMap contributors，衍生数据库采用 ODbL 1.0。高程、遥感与地表分类见 [数据声明](travel/NOTICE.md)。

[IV 历史说明、测试和对照图](https://github.com/kbob3687-hub/APEX--/tree/v4.0.0) · [V 驾驶指南](上路指南.txt)

## 工程与许可

[原创代码 MIT](LICENSE) · [Three.js MIT](source/three-LICENSE.txt) · [美术来源](素材来源.txt) · [版本溯源](VERSIONS.md)

公开树保留游戏源码、运行资产、构建输入与回归测试。原始 Blender 母版、采集数据和大批测试记录另存开发档案。历史目录中保留了部分 IV 的源资产与验收资料。首次开源时已存在的成品保留在 Git 历史中，后续成品只发布到 Releases。
