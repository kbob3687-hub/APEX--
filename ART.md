# APEX IV　表面与光

[滑动对照](验收/对比.html) · [照片与逐帧数据](QA.md) · [烘焙与移植说明](DEVELOPMENT.md)

## 回到真实照片

先看实拍里的材质怎样随光线变化，再在游戏相同机位切换版本。实拍只作视觉参考，不参与纹理生成。左右两图分别取自 APEX III 和 IV 的 WebGL 画布，原图未经调色。

| 实拍线索 | 旧版问题 | 新版观察点 |
| --- | --- | --- |
| [海湾波形护栏](https://commons.wikimedia.org/wiki/File:Guardrail_by_the_bay_road_in_Norrkila.jpg)和[连接端](https://commons.wikimedia.org/wiki/File:Guardrail_on_the_main_road_in_Loddebo.jpg)的金属反光跟随折边，有深色接缝和扣件阴影。 | [旧护栏](验收/720/v3/hardware.png)近看接缝与板面高光缺少起伏。 | [镀锌钢板](验收/720/v4/hardware.png)保留波形几何，螺栓、冲压痕、镀层色差和金属粗糙度分开处理。观察[掠视角](验收/720/v4/beam.png)下整段的连续性。 |
| [下坡的湿路](https://commons.wikimedia.org/wiki/File:The_wet_road_down_-_geograph.org.uk_-_1955714.jpg)和[乡间雨后](https://commons.wikimedia.org/wiki/File:A_wet_road,_Baronagh_-_geograph.org.uk_-_8397778.jpg)的倒影被裸露石粒和积水深浅打断。 | [旧路面](验收/1080/v3/rain.png)已有车辙和积水，近处粗糙度与骨料阴影缺少联系。 | 对照[干燥近景](验收/1080/v4/road.png)和[雨中近景](验收/1080/v4/rain.png)。基色、法线、粗糙度和遮蔽取自同一块三米见方的路面，降水和车灯在运行时改变表面。 |
| [车尾实拍](https://commons.wikimedia.org/wiki/File:Ferrari_F430_-_rear_view_-_geograph.org.uk_-_1456860.jpg)中天空亮带、车窗和轮胎的反射强度各不相同。 | [旧轮组](验收/1080/v3/brake.png)碟面小孔像深色标记，橡胶与卡钳在摄影模式下尤其光滑。 | [新轮组](验收/1080/v4/brake.png)能看到沉孔边缘、磨痕与模压字样。转动的刹车盘和跟随转向的前卡钳分开，后卡钳固定在车身上。[隧道侧后方](验收/720/v4/arc.png)可看灯带在车身上的高光。 |
| [林间公路](https://commons.wikimedia.org/wiki/File:2019-09-19_%28125%29_Wiener_Stadtwanderweg_1_-_Forest_road_of_Wildgrubgasse_to_Wildgrubenbr%C3%BCcke,_Vienna,_Austria.jpg)的枝叶、地被和林下空隙组成深浅不同的层次。 | [旧林道](验收/1080/v3/woods.png)树影已有明显层次，林下护栏与路面受光较平。 | [松涛林道](验收/1080/v4/woods.png)检查树荫内的路面、岩体和镀锌板，树影随日照移动。主体树种延续原版，远处仍可看出重复。 |
| [大苏尔](https://commons.wikimedia.org/wiki/File:Big_Sur_coast,_California.png)与[太平洋海岸公路](https://commons.wikimedia.org/wiki/File:Pacific_Coast_Highway_California_%28180109565%29.jpeg)的岩壁有破碎层理，越远的山体对比越低。 | [旧海崖](验收/1080/v3/cut.png)部分扫描网格被坡面吞没，遮蔽混在颜色中。 | [新海崖](验收/1080/v4/cut.png)将缝隙与基色分离。按真实地形三角面调整乱石，剔除重复和埋得过深的实例。 |

## 选择烘焙内容

在同一帧改变材质输入，可单独观察[钢梁的表面起伏](验收/烘焙.html#hardware/normal)、[轮组的遮蔽](验收/烘焙.html#brake/ao)、[雨后公路的粗糙度](验收/烘焙.html#rain/roughness)和[固定顶灯的漫反射](验收/烘焙.html#lamp/both)。观看时可点“放大”，再移动鼠标选择区域。

- **会动的部件**只携带自身的材质和几何信息。车壳保留原网格的顶点可见度，车轮随轴旋转。刹车盘用独立的碟面遮蔽，去掉原有的假孔贴片。胎壁和卡钳用微观遮蔽与原有局部可见度的较小值，避免同一凹陷被连续压暗。清漆、玻璃、雨珠、灯带高光和车影由游戏计算。
- **室外静物**的贴图没有固定方向的日光。W 形护栏由 [钢梁母版](source/cycles/W-beam.blend)投射到相同展开长度的截面。三种岩石分别按实机导出的 UV、尺寸和法线重新对齐，投射未覆盖的部分回填原扫描，遮蔽置为中性。路面采用 [Poly Haven Asphalt 02](https://polyhaven.com/a/asphalt_02) 的位移、颜色、OpenGL 法线和粗糙度。高度幅度按 14 毫米建模，属于美术标定。
- **固定灯具**在[隧道样段](source/cycles/Gallery.blend)的黑色环境中只烘直接和间接漫反射。灯光图集不含表面颜色、太阳、车灯或车辆。贴图按灯位周期铺入拱顶、墙面、路缘和 A0 路面，入口处平滑过渡。墙脚和路面不再对这份辐照度重复乘入微观遮蔽。车身用灯具位置和实时视线求高光。可对比夜间同位置[熄灯](验收/720/v4/nosun.png)和[开灯](验收/720/v4/headlamp.png)。
- **输出与检查**采用线性光照和 AgX 映射。极致档支持半浮点缓冲时，内部 alpha 保存已有的可见度，接触遮蔽只补未覆盖的部分。屏幕空间近似仍可能影响强光和边缘。最终照片与浏览器画布使用不透明输出。HDR 指内部计算，显示输出为 SDR。

## EEVEE 与 Cycles

[刹车盘对照](验收/对比.html#lab/BLENDER_EEVEE_NEXT)用两个引擎分别拍高模和低模，保持棚灯、相机和 AgX 设置一致。这一项刻意不叠加 AO，便于判断法线和材质本身。低模仍能表达孔缘反光，但无法在斜角重现真孔的视差。EEVEE 适合迭代轮廓、展开接缝和反光，Cycles 用来制作投射贴图、局部遮蔽和固定照明。以 WebGL 画面验收最终外观。

实现依据可查 [Blender 烘焙选项](https://docs.blender.org/manual/en/5.0/render/cycles/baking.html)、[EEVEE 工作方式](https://docs.blender.org/manual/en/5.0/render/eevee/introduction.html)与 [Three.js 颜色管理](https://threejs.org/manual/pages/color-management.html)。工程实际使用 Blender 4.3.2 和 Three.js 0.179.1，重建时以随包脚本为准。素材来源和许可见[工程说明](DEVELOPMENT.md)。

### 让固定灯光材质提前就绪

灯光贴图已经烘好，显卡第一次使用对应的材质程序仍需要时间。调整前，在山路约 2.33 公里处首次提交隧道壳体时捕捉到了编译和链接。现用加载期间的一次主相机绘制提前提交这份材质，完成后恢复正常视锥剔除。没有把日照、车灯或车身反射写入静态贴图。可核对[同机位像素检查](验收/regression/prior720.json)、[渲染调用记录](验收/预热/after.json)和[实机帧时间](验收/帧率.html)。

## 仍能看出游戏痕迹的地方

护栏扣件和字样贴近观察会偏软，法线贴图不能改变外轮廓。斜坡岩石的层次与树冠在细节等级切换时会出现小幅跳变。湿路近似为车辆附近的局部反射面，急坡和画面边缘可能错位。车身环境反射分帧刷新，高速经过密林可能滞后。远山、桥索、树冠、城镇店面和海浪都保留了简化。
