# 分时主图统一原语渲染

本文定义单日与五日分时主图的价格范围、统一渲染路径、投影复用与公共渐变能力。

## 价格范围

自动纵轴范围同时包含当前可见价格、均价与有效昨收基准，再对合并后的值域每侧添加可见振幅的 10% 留白（完全平盘时按绝对值或 1 的 0.01% 留白）。0% 参考线、涨跌面积和百分比轴共享同一个昨收；昨收缺失时只按可见价格与均价拟合，不补造 0% 基准。手动轴范围与平移缩放优先于自动范围。

## 统一渲染

单日与五日分时都使用 `createPriceSeriesLayer` 的 `draw-list` 主图层（`createTimeSharePainter`），共享 `projectTimeShare` 投影：

- 价格线、均价线、昨收参考线与涨跌面积全部提交公共原语；业务层拿不到 Canvas 上下文。
- Scene 统一负责裁剪、层序、合批、GPU 直出与失败回落。
- 帧准备阶段提供 `timeShareGeometry`（交易日、连续槽位段、日界网格线）与唯一的 `timeShareBaseline`；渲染器只消费帧级分段与昨收，不重建交易时段规则，也不从扁平点列反推边界。
- 投影保留世界 X、屏幕 Y。`createTimeSharePainter` 用 `createProjectionRevision` 判断复用：显式输入包括数据版本、数据视图、昨收基准、内容宽度、session 槽位数、交易日数与段数、每日数据范围与像素边界、每段数据范围，以及通用投影输入（数据长度、可见范围、slotGrid、kWidth/kGap/kWidthPx、DPR、Pane 高度、轴显示范围/内容区/刻度类型与中心点数组）。主题与 `scrollLeft` 在提交时绑定为颜色与 `offsetX`，不改变保留几何。
- 无 `dataRevision` 的独立调用每次重新投影；缓存属于 Layer，`dispose()` 清空。
- 无数据、无几何或数据为空时输出空投影；每段价格/均价至少两个有效点才提交；昨收无效时只输出价格线与均价线。
- 面积在每次穿越昨收处插入精确交点，拆成互不重叠的上升/下降条带，以 `fill` 的 `band: true` 提交；跨交易日或槽位缺失不连线，条带路径保持当日分段。

## 公共渐变能力

`fill.fade { fromY, toY }` 表达屏幕逻辑 Y 上从原色到透明的线性衰减，允许向上衰减；范围外钳制到 `0/1`，两端相等与不设置等价。原色 alpha 和 `fill.opacity` 与衰减系数相乘；透明终点依靠真实背景合成，不混入主题背景 RGB（分时面积的具体范围见 [分时面积渐变与昨收参考线](./timeshare-area-gradient.md)）。

- Canvas 后端使用原色 RGB 的透明终点，避免向透明黑插值导致暗边；WebGL/WebGPU 在片元阶段按屏幕 Y 求 alpha。
- GPU 网格共享布局 `MESH_FLOATS = 9`（位置、颜色、数据空间模式、渐变 `fromY/toY`）；直绘、stencil mask 与 stencil cover 使用同一顶点步长，cover 也用共享布局计算起始顶点。
- WebGL 离屏目标存储大于当前批次目标时，viewport 与 scissor 对齐左上角合成区域；解析式描边每次 draw 从该批 `first` 绑定实例属性偏移，保证参考线、面积、价格线交错提交时不串批。

## 描边

价格与均价线使用屏幕空间、不透明、圆连接、圆端帽的 1px 描边，满足解析式胶囊 SDF 路径条件；Canvas 后端继续使用浏览器原生描边，半透明颜色仍遵守统一引擎的三角化策略。

验证位于 `engine/renderers/timeShareRendering/__tests__/timeShareRendering.test.ts`（无 ctx 输出、涨跌交点、昨收范围、交易段与缺槽断段、空数据、缓存更新、渐变与直出参数），真实浏览器像素由 `bench/primitives.html` 覆盖。
