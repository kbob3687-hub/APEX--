# 沿海植被与烘焙

植被原始模型由 [tevy](https://tevy.dev/) 按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。models 目录原样保存 14 种树木和草本植物的 v1 高精度 GLB，以及其中四种树的 v1 LOD2。KTX2 颜色和法线贴图内嵌在相应模型中。manifest.json 记录各模型页面、版本化下载链接、文件长度与 SHA-256。原件可在能解码 Meshopt 和 KTX2 的 glTF 工具中打开。

## 运行时资源

- 近处欧洲赤松、悬铃木和意大利柏树采用实例化三维网格。pack.py 解码、量化顶点和三角索引，整理树皮与叶片的纹理坐标，输出 trees.json 和 branches.webp。每份网格的顶点按位置、法线、纹理坐标、线性顶点颜色排列，均以小端 16 位有符号整数存储，位置按 1024 缩放，其余属性按 30000 缩放。
- bake.html 用正交相机与方向光烘焙，bake.py 将 14 种植物的 15 个投影视图排列在 canopy.webp 中。tiles.json 记录图集坐标、模型尺寸与根部偏移。图集与网格都随游戏离线打包。
- src/grove.js 依据坡度、海拔和道路分区播种。预设数组 presets 调整分区显示范围、近处网格替换距离、路边三维树木的横向范围及草丛密度。山体树群沿实际网格三角面分布。修改 land.js 的道路区块宽度或横向采样位置时，同步更新 plantingSurface。
- 新平台可直接从高精度 GLB 重新烘焙。若切换更高面数的近景模型，需检查索引是否超出 65535、纹理槽数量及顶点颜色的量化范围。极致预设当前提高视距和三维替换范围，近景网格仍采用同一等级，远景以根部为锚点，使用面向相机的贴片及曲面法线近似。近景和远景切换时可能出现轮廓变化。

## 可选重建

正常游玩和已有资源的代码打包无需执行这一步。以下命令在 APEX 工程目录执行。烘焙需要本机的 Google Chrome，脚本只在运行期间通过回环地址读取工程文件。建议在独立 Python 环境使用 Python 3.12。macOS 或 Linux 可以用 python3 代替 python。

~~~sh
npm ci
python -m pip install numpy scipy pillow playwright
python source/grove/bake.py
python source/grove/pack.py
npm run build
~~~

脚本将中间图写入系统临时目录，也可在各脚本的第一个参数中指定独立缓存目录。修改源模型或烘焙参数后，选用新的空缓存目录。不同浏览器版本和 GPU 的纹理转码可能造成像素差异。
