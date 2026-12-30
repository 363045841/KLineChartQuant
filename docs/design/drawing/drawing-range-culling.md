# 绘图按可见区间裁剪

本文规定帧投影按水平逻辑索引区间裁剪图元以跳过不可见图元几何计算的契约。

## 契约

- 每个 `DrawingType` 声明水平逻辑索引范围 `extent(drawing)`，返回 `{ start, end }`；`end` 按闭区间参与相交判断，`null` 表示该侧无界。
- `projectDrawingsForFrame` 在 `resolveVisibleDrawing` 中先解析锚点，再用 `intersectsDrawingRange(extent, frame.range)` 判断是否与可见索引区间相交；不相交的图元不进入几何计算与绘制列表。
- 默认范围取锚点逻辑索引的包围盒（`anchorExtent`），并尊重 `extend: left | right | both`：声明延伸的一侧为无界。整轴可见的形状（水平线、十字线、时间/水平类单轴图元等）显式返回 `UNBOUNDED_DRAWING_EXTENT`；射线只开放延伸侧；无法定位锚点或未注册定义按整轴可见处理，宁可多画也不误裁。
- 只做横向裁剪，纵向由价格轴与 canvas 裁剪负责；视口左右各多保留一根 K 线（`DRAWING_RANGE_MARGIN = 1`），覆盖锚点外侧可能溢入视口的文字、线帽与端点。
- 时间锚点先解析成逻辑索引再判断；未来槽位按解析后的索引判断。选中图元同样参与裁剪（视口外不产生几何、手柄或轴标签），但轴标签/价格范围仍只用可见锚点。

## 不变量

- 裁剪不改变图元存储额度或脚本引擎回收规则；不可见图元只是不投影。
- 裁剪不改变锚点解析、选择、命中与轴装饰语义；命中/价格范围/渲染共用同一 `resolveVisibleDrawing` 与 `FrameCoordinates` 解析。
- 形状显式声明范围的能力来自 `DrawingType.extent`；投影层不按 kind 猜范围。
