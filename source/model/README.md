# Vela S 车辆资产

车身与座舱均为本项目原创几何。用 Blender 4.3.2 生成和导出，可直接打开 `VelaS.blend` 或 `Cockpit.blend` 检查、修改。尺寸以米为单位，Blender 车头朝 +Y，向右为 +X，导出 glTF 后车头朝 −Z，向上为 +Y。

## 重建

在此目录打开 PowerShell。若 Blender 不在 PATH 中，可把命令里的 `blender` 换成 Blender 可执行文件的完整路径。运行前请备份手工改过的同名文件，脚本会重新生成两个 .blend 及 `../../assets/` 下的同名运行时资源。

```powershell
blender -b --factory-startup --python-exit-code 1 -P vela.py
blender -b --factory-startup --python-exit-code 1 -P cockpit.py
blender -b --factory-startup --python-exit-code 1 -P bake_vehicle.py
```

脚本使用 Blender 自带 Python 和 `apex_mesher.py`。生成后按项目说明重新打包 HTML，游戏才会读取更新后的模型。

## 车体与相机

- `vela.py` 通过纵向截面与三次插值放样车壳，分别生成轮拱、前后端面、温室玻璃、风道和内衬。各材质独立合批，动态零件保留局部轴心。运行时车身为 134,384 个三角形。
- `WheelFL`、`WheelFR`、`WheelRL`、`WheelRR` 均绕局部 X 轴滚动。前轮与独立前制动钳 `SteerFL`、`SteerFR` 同步绕 Y 轴转向。轴距 2.70 米，滚动半径 0.358 米。
- `cockpit.py` 使用驾驶员眼点作为原点，生成驾驶位前方可见区域，独立于外部车体。运行时为 36,614 个三角形。`Wheel` 为方向盘旋转节点。数字仪表、转向动画、皮革与织纹细节由 `../../src/cabin.js` 实时生成。
- 玻璃采用深色反光材质。后视镜显示环境反射，不能用于判断后方路况。方向盘辐条在大角度转向时可短暂遮挡实体仪表。

源文件里保存了分材质网格。清漆、环境光、动态制动发光及实时仪表需在游戏里观察。
