# 工程与迁移

## 迁移前后核对

公开仓库保留标准版 HTML、全部源素材与验收数据。高清 HTML 须在本地运行 `npm ci` 和 `npm run build:hd` 生成。要复核本次快照，请在未改动的克隆中完成高清构建，再运行 `python tests/audit.py`（推荐 Python 3.12）。脚本逐项核对 SHA256SUMS.txt、截图、测量结果与构建文件。只验收烘焙产物可用 `python source/cycles/rebuild.py --verify`。公开副本移除了七份 Blender 工程的文件浏览器目录和六张预览图的 File 元数据，渲染像素保持不变。

迁移时请完整保留文件名和目录结构。校验清单对应此次发布的参考版本。修改源码、贴图、行尾或重新生成资产都会改变摘要，日常修改可单独使用 `npm test` 和 `npm run build`。本仓库没有附带旧版可执行文件，III 与 IV 的历史截图及帧率数据已随附。

## 最小重建

使用 Node.js 22 或 24、npm、Three.js 0.179.1 和 esbuild 0.25.9。本机开发环境为 Windows 11、Python 3.12 与便携版 Blender 4.3.2。开发工具只在重建资产或打包时需要。游戏逻辑不依赖 Windows API。

在本目录执行以下命令。在 PowerShell 的执行策略限制 npm 脚本时，直接调用 npm.cmd 即可。

~~~sh
npm ci
npm run build
npm run build -- --hd
npm test
node tests/clearance.mjs 1
~~~

两个构建目标分别产生 APEX.html 和 APEX-4K.html。纹理、GLB、脚本和字体以外的界面元素均随文件嵌入。字体使用本地系统字体回退。启动时不发起网络请求。构建脚本用文件名匹配 source/hd 中的高分辨率原件。测试构建可在构建命令末尾传入 `--outdir=preview`，避免覆盖原始 HTML。切换平台后在目标机器重新执行 npm ci，避免复制另一平台的 esbuild 二进制文件。

## 资产

- 在 Blender 中打开 [VelaS.blend](source/model/VelaS.blend) 或 [Cockpit.blend](source/model/Cockpit.blend) 可继续编辑。车身和独立驾驶舱均由 Python 参数建模，保留放样、断面、曲线、字标、轮组与材质。两个导出脚本共享构造函数。每次生成会重写对应的源场景与 GLB。手动编辑前另存副本。
- [植被原件与重建方法](source/grove/README.md) 记录高模、烘焙、压缩和实例网格的处理方式。标准版和高清版共享烘焙资源，近景网格和远景图集独立于原始高模。
- 原始 4K 材质与天空在 source/hd 中，标准版使用独立的 1K 材质及 2K HDR 天空。路面磨损、标线、海浪与日落色调由着色器生成。
- 调整车身时保持导出后的坐标约定。单位为米，+Y 向上、前方为 −Z，前后轴位于 z=−1.35 和 +1.35。轮组 WheelFL、WheelFR、WheelRL、WheelRR 的原点是轴心。车漆、车窗、刹车灯等运行时效果依赖 Paint、Glass、Tail、Brake 等名称。
- 重建车辆时将下面的 blender 换成目标平台的 Blender 可执行文件路径。已有 .blend 和 .glb 可直接使用。

~~~sh
blender -b --factory-startup --python-exit-code 1 -P source/model/vela.py
blender -b --factory-startup --python-exit-code 1 -P source/model/cockpit.py
blender -b --factory-startup --python-exit-code 1 -P source/model/bake_vehicle.py
blender -b -t 3 --factory-startup --python-exit-code 1 -P source/coast/bake.py
npm run build
~~~

车辆原始导出保存在 assets/vela.glb。bake_vehicle.py 用 Blender BVH 追踪遮挡并写入独立的 assets/vela_ao.glb，材质在渲染时读取 _visibility。只重建原车后需再运行此步骤。扫描岩石原始 glTF、外部二进制和 2K 材质在 source/coast。旧版 bake.py 可生成四级网格和旧的贴图。当前岩石改由 source/cycles/rocks.py 直接从原扫描投射，保留四级网格与 UV，运行时不再读取旧的合成遮蔽贴图。如重新生成四级网格，必须同步重建三个石材并重新贴合地形。

## Cycles 资产链

运行和打包可直接使用随附的成品。重做烘焙时先保存手工修改的版本，生成脚本会按文件名写回 .blend、贴图和相应数据。建议在副本中使用 Blender 4.3.2。以下命令均在项目根目录运行。可把 blender 换成便携版可执行文件的完整路径，例如 macOS 应用包内的 Contents/MacOS/Blender。Python 启动器依次执行任务，建模、投射和图像运算由 Blender 自带 Python 与 NumPy 完成。

~~~sh
python source/cycles/rebuild.py --verify
python source/cycles/rebuild.py rail rotor caliper sidewall --blender blender
python source/cycles/rebuild.py stone0 stone1 stone2 --blender blender
node source/coast/fit.mjs
python source/cycles/rebuild.py aggregate gallery --blender blender
python source/cycles/rebuild.py lookdev --blender blender
npm run build
npm run build -- --hd
~~~

也可用 `python source/cycles/rebuild.py all --blender blender` 顺序重做全部 Cycles 阶段。地形贴合是单独的 Node 步骤。生成后用 `node tests/clearance.mjs 1` 复查，并分别在标准版和高清版用 `tests/capture.py --audit` 验证。跨设备的采样噪声、压缩输出和计时会有差异。若换了路线、改了截面或模型坐标，应先同步脚本中的单位与 UV。

| 入口 | 母版、数据与约定 |
| --- | --- |
| [core.py](source/cycles/core.py) | 烘焙器、Selected to Active、切线法线、EMIT 基色和局部 AO、线性下采样与 PNG 输出。详细参数和每次烘焙耗时在 [master](source/cycles/master) 的 JSON 中。 |
| [rail.py](source/cycles/rail.py) | [W-beam.blend](source/cycles/W-beam.blend) 每段 4 米，展开截面和 UV 同步写入 [rail.json](assets/cycles/rail.json)。 |
| [rotor.py](source/cycles/rotor.py)、[tyre.py](source/cycles/tyre.py)、[caliper.py](source/cycles/caliper.py) | [碟盘](source/cycles/Ceramic.blend)、[胎壁](source/cycles/Mould.blend)、[卡钳](source/cycles/Caliper.blend)各用独立投射面。实际轮组由 src/vehicle.js 在原轴心上重建 UV 和接缝，切勿合并旋转部件与卡钳。 |
| [rocks.py](source/cycles/rocks.py) | 按原始投射尺寸逆转导出坐标和非均匀缩放。读取 assets/cliffs 的实际二进制网格。[坡面程序](source/coast/fit.mjs)以游戏地形三角面求乱石组的接地高度，输出 [毫米修正](assets/cycles/slope.json)与[逐点统计](source/coast/fit.json)。改变道路或植被以外的地形几何后重算。 |
| [aggregate.py](source/cycles/aggregate.py) | 3 米沥青扫描分块重建，边缘重复并保留 24 像素重叠，再切回各块中心。位移原件和[来源校验](source/cycles/asphalt.json)已包含，无需调用联网下载脚本。 |
| [gallery.py](source/cycles/gallery.py) | [隧道灯组](source/cycles/Gallery.blend)按连续三跨烘焙，外侧加保护跨。src/gallery.js 读取图集和 [分区](assets/cycles/gallery.json)，起止点或灯距变化需重做。 |
| [lookdev.py](source/cycles/lookdev.py) | EEVEE 和 Cycles 的独立棚拍只供观察。使用相同机位、照明和曝光，保留冷启动与复渲耗时。 |

### 贴图和着色器

标准贴图在 [assets/cycles](assets/cycles)，高清文件在 [source/cycles/master](source/cycles/master)。构建时替换同名 PNG。打包前用 `python source/cycles/rebuild.py --verify` 验证母版输出。`src/baked.js` 按 sRGB 读取基色，法线和材质数据使用 NoColorSpace、flipY 开启、关闭预乘。_nra.png 的红绿为 OpenGL 切线 X、Y，蓝为粗糙度，alpha 存环境可见度，着色器补出正 Z。灯光贴图按平方根编码，解码后在线性空间参与漫反射。标准版与高清版使用相同算法。

## 代码入口

| 模块 | 作用 |
| --- | --- |
| src/main.js | 模式、键盘和手柄输入、计时、暂停、本地记录、摄影导出、QA 入口 |
| src/route.js | 闭合曲线、弧长查表、坡度、横坡与横向地形高度 |
| src/drive.js | 120 Hz 二轮等效车辆模型，纵向速度、前后轮侧偏、低速运动学、漂移回正、巡航速度规划 |
| src/network.js | 母线和四条曲线支路，双向坐标、渐宽区、分流选路和并道控制 |
| src/districts.js、urban.js、promenade.js | 桥梁和支路几何、店面、棕榈树、窗灯、地面光斑和路标 |
| src/atlas.js | 路网投影、位置与传送点 |
| src/weather.js | 日照、月色、雾、雨滴、湿路投影与反射预算 |
| src/erosion.js、formation.js | 三平面岩壁投影、按屏幕大小分级的扫描岩体与礁石 |
| src/pavement.js、verge.js、galvanized.js | 干湿沥青、路肩与镀锌护栏 |
| src/foliage.js、sedge.js | 树皮、冠层透光、地被草叶 |
| src/contact.js | 极致写实的线性 HDR 渲染、深度重建和屏幕空间接触遮蔽 |
| src/world.js | 四档渲染预设、分区可见性、相机与场景整合 |
| src/sky.js | HDR 天空、海面、雾、主光、阴影及预滤波反射 |
| src/land.js、works.js | 岩壁、道路、地形、护栏、标牌、桥梁和隧道 |
| src/grove.js | 实例网格、图集、视距及地形贴合 |
| src/vehicle.js、cabin.js、effects.js | 模型材质、轮轴、悬架、镜头、座舱仪表、局部反射、胎痕与烟尘 |
| src/audio.js | Web Audio 合成双声道点火脉冲、传动、路噪、风声、雨声、碰撞和隧道回声，提供五路分轨音量 |
| src/ui.js、style.css | 中文菜单、路线图、仪表和入弯提示 |

路线以纵向里程和车道横向偏移表示车位，车辆可在路宽内选择线路及倒车。要扩展到越野、岔路或多层路网，需重做路线定位与碰撞。修改路长时同时更新 UI 里程标签、路面贴图重复周期、分段坐标、巡航验收和本地成绩的存储键。摄影模式冻结物理，镜头在车辆附近运行。

## 素材来源与许可

- Three.js 的 MIT 许可随附在 [source/three-LICENSE.txt](source/three-LICENSE.txt)。构建工具及开发用包的精确版本见 package-lock.json。
- [Poly Haven 素材许可](https://polyhaven.com/license)为 CC0。天空取自 [Qwantani Sunset](https://polyhaven.com/a/qwantani_sunset_puresky)，由 Greg Zaal 和 Jarod Guest 制作。地表使用 Asphalt 02、Rock Face 03、Sparse Grass、Gravel Road 与 Concrete Wall 004，详情在 [素材清单](source/hd/manifest.json) 中，含作者、原始页面和本地文件校验值。
- 本次扫描资产来自同一 CC0 库，详见 [岩块](https://polyhaven.com/a/rock_09)、[海岸乱石](https://polyhaven.com/a/coast_land_rocks_03)、[海蚀崖](https://polyhaven.com/a/coastal_cliff_02)、[松树皮](https://polyhaven.com/a/pine_bark) 和 [沥青](https://polyhaven.com/a/asphalt_02)。source/coast 的各个 source.json 与 [松树皮清单](source/grove/pine_bark.json) 记录原始 URL。实拍比较只保留链接。
- [tevy 植被](https://tevy.dev/)采用 CC0 许可。每个 GLB 的下载位置、尺寸和校验值均见 [植被清单](source/grove/manifest.json)。
- 路线、车身造型、座舱、道路设施、界面和程序声效为本项目制作。没有使用现成商业赛车游戏的地图、车辆、音轨或标识。

## 浏览器验收

在 Python 3.12 环境中安装 Playwright、NumPy 和 Pillow，并使用本机 Chrome。Windows 如果存在多个 Python，可用 `py -3.12` 代替 python。这些测试使用临时浏览器用户目录。普通启动无需任何开发依赖。在项目根目录执行以下命令。

~~~sh
python -m pip install playwright numpy pillow
python tests/browser.py --out check/inputs
python tests/browser.py --out check/lap --lap
python tests/browser.py --out check/flow --lap --quality 0
python tests/capture.py check/720 --channels --only brake,hardware,cut,road,woods,lamp,bay,exit,rim,quarry,rock,arc,headlamp,nosun,cape,beam,rain,mist
python tests/capture.py check/1080 --build APEX-4K.html --q 3 --height 1080 --audit --only brake,hardware,cut,woods,lamp,rim,road,rain
python tests/capture.py check/slope --channels --only bank,stone-bed
python tests/play.py check/normal
python tests/viewers.py check/viewers
python tests/check_frames.py
python tests/check_frames.py 验收/1080/v4
python tests/explore.py --out check/forks
python tests/keyboard.py --out check/keys
python tests/audio.py
~~~

如有同级 APEX3 工程，可重跑前后对照。在上面的截图命令中将 --build 指向第三版的同名文件，删去 --channels 或 --audit，输出到另一目录。性能测试不使用截图的固定时钟。按同一台机器同一电源状态顺序运行，避免同时执行其他渲染任务。

~~~sh
python tests/pair.py check/perf720 --order ABBA --seconds 16
python tests/pair.py check/perf1080 --q 3 --height 1080 --seconds 12 --order BAAB --a ../APEX3/APEX-4K.html --b APEX-4K.html
python tests/pass_counts.py check/passes
python tests/sound_parity.py check/sound
~~~

`tests/pass_counts.py` 按帧缓冲区统计绘制提交量。`tests/profile.py` 的同步 GPU 读回会阻塞渲染，仅供定位瓶颈。`tests/capture.py` 使用 56 个固定步长的动画帧稳定相机和反射，不能从这些画面的测试状态估算实际帧率。`tests/texels.py` 读取 GPU 返回的离散纹素，`tests/ablate.py` 在静止帧逐项关闭材质通道，最后恢复并逐像素比较。完整一圈的自动控制器使用与玩家相同的油门、方向与制动接口，圈速不能代表人类玩家。

开发支路时注意 network.js 的控制点与路肩、land.js 的标线区间、districts.js 的 UV、物理碰撞宽度和地形净空。支路里程从分流点起算，系统在并道时转换坐标并保留车速、姿态和传动状态。地图变化后应以 0、1、2、3 运行 tests/clearance.mjs，最后在浏览器中检查接缝和植被。

## 复现首弯的停顿测试

保留原提示、纯中文提示的界面源文件和最终仪表箭头。三种版本共用相同场景、车辆、物理、镜头与音频。首弯对照和同机位截图分开运行。以下命令使用 Python 3.12、Node.js 与前文的依赖。在装好 npm 依赖后，从工程根目录执行。生成目录需要为空。

~~~sh
python tests/turn_build.py check/turn-build
python tests/turn_compare.py check/turn-series --original check/turn-build/A.html --text check/turn-build/B.html --canvas check/turn-build/C.html
python tests/turn_image.py check/turn-images --game check/turn-build/A.html --label original
python tests/turn_image.py check/turn-images --game check/turn-build/B.html --label bendtext
python tests/turn_image.py check/turn-images --game check/turn-build/C.html --label bendcanvas
node tests/turn_logic.mjs
~~~

第一条命令用工程副本重建三个可执行文件。第二条命令按 A、B、C、C、B、A 的顺序启动六个独立 Chrome 进程。以车驶入 180 米至离开 265 米之间的帧为准。每次运行另存完整的起步帧记录。为减小干扰，实测时请关闭其他大型程序。硬件频率、驱动缓存、后台进程与温度仍会影响结果。

最后一条命令在简化的 DOM 和 Canvas 环境中调用两个版本的实际仪表代码，用两份改动前的计时圈记录与多种速度重复检查转向、建议速度、指示距离及显隐时机。画面效果以 Chrome 实际截图为准。随包[首弯对照](验收/首弯.html)使用原始六次测试数据。重建图表可运行 python tests/turn_chart.py 和 python tests/chart.py。它们读取验收目录内的记录。

为复现当时的条件，turn_build.py 会在临时副本中换回使用预热优化之前的 gallery.js。A、B、C 三份测试均未预热隧道，只有提示不同。常规开发仍使用工程根目录的 npm run build 与高清版构建命令。

## 复现隧道材质的首次提交

~~~sh
python tests/check_prime.py
python tests/gallery_probe.py check/gallery
python tests/check_seconds.py
python tests/chart.py
~~~

第一条在只读内存映射中跳过两份 HTML 各自新增的 116 字节，计算原始散列，核对交付版并检查预热记录。第二条在新的空目录创建两份临时构建，分别在 Chrome 中驾驶并保存 before.json 和 after.json。加 --build-only 只导出两个带记录功能的 HTML。正式游戏没有安装这套分析钩子。

在 2280–2380 米内，events 按行记录里程、调用名称、耗时毫秒、物体及材质名称等。FIRST 表示几何体、材质与绘制目标类别的组合首次被观测。计时包括驱动等待，仅用于定位。warm 中 boot 为真表示加载尚未完成，camera 为真表示相机直接挂在场景上，visible 记录物体的 frustumCulled 属性，表示是否允许视锥剔除，不能用它判断物体是否在屏幕内。比较时在 2290–2370 米选取最大帧时间，避免区间两端的记录开销。

最后两条从七份整圈 CSV 重建[逐秒记录](验收/regression/seconds.json)和[离线曲线](验收/帧率.html)。需要重测时，将下列输出保存在验收目录之外，保留项目内的原始测试和校验清单。

~~~sh
python tests/browser.py --out check/balanced --lap
python tests/browser.py --out check/flow --quality 0 --lap
python tests/play.py check/high-res --build APEX-4K.html
~~~

性能比较时一次只运行一个游戏进程。可用原始 CSV 重新统计分位数。帧率曲线中的最低秒数按从起点开始的完整秒分组，并非滑动窗口。

## 复现烘焙分层和运行成本

~~~sh
python tests/capture.py check/layers --plates
python tests/plates.py --pixels
python tests/view_plates.py check/viewer-plates
python tests/cost.py check/render-cost
~~~

第一条输出新采集的 720p 原始 PNG 和参数到 check/layers/plates。第二条逐像素重算随包分层对照中的差值和哈希，第三条使用无头 Chrome 检查离线交互。要用新图生成网页，先将 check/layers/plates 复制为 check/分层，再运行 python tests/plates.py --render check。需要整版对比和性能曲线链接时，将相邻的对比页、帧率页及其数据一起复制。

最后一条在空目录生成标准版的对照副本，移除指定着色器内的八处贴图读取，关闭相应的贡献系数，自动跑 12 个片段并输出汇总。正常交付文件不被修改。对照副本仍保留内嵌贴图和原模型，所以这项结果不能用于估计资源下载或加载开销。为避免覆盖旧记录，复测使用新的输出目录。
