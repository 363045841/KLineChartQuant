# Script OHLC Plot 与美国线

## 对外接口

`plot.Candle(open, high, low, close, name, options?)` 与 `plot.Bar(open, high, low, close, name, options?)` 在 `onBar` 内逐根输出，返回 `void`。OHLC 使用独立数据点（`OhlcPlotPoint`），不借用单值 `PlotPoint`，不能作为 `fill` 边界（`validatePlotFills` 拒绝 OHLC）。

两者都支持 `label`、`visible`、整数 `offset`、正整数 `showLast`、逐 bar 的 `color`；`Candle` 额外支持逐 bar 的 `wickColor` 与 `borderColor`，`Bar` 只接受整体颜色（传 `wickColor`/`borderColor` 在声明校验阶段拒绝）。整列元数据在一次运行内固定，颜色可以变化；宽度跟随 K 线间距，不接受 `size`、`baseline`、`location`、`textColor`。

## 语义

- 遵循 Pine 的四价格顺序 `open/high/low/close`：任一价格缺失（`null`/`NaN`）或不合法时整根留空；无穷值也拒绝，错误类型直接拒绝。四个输入的最大值作为 high、最小值作为 low。
- 颜色由脚本逐 bar 提供，不自动套用主图涨跌规则。实体 `color` 缺省沿用 Plot 默认色；未指定的 `wickColor`/`borderColor` 跟随实体色，显式 `null` 隐藏对应部分；实体为 `null` 且边框有色时得到透明内部的空心蜡烛（`resolveOhlcShape` 选择 `hollow-candlestick`）。
- `showLast` 相对整个输出列末尾计算，不随可视窗口改变；`createOhlcPlot` 在产出时通过 `keepPlotTail` 清空末尾 N 根之前的点，`offset` 在渲染时按显示下标统一应用（`plotPointAt`）。渲染、图例和价格范围共享同一裁剪结果；有效 OHLC 的 high/low 用于自动缩放，图例显示 O/H/L/C。

## 共享渲染

- `ohlcGeometry`（`engine/renderers/ohlcGeometry`）只接收屏幕价格坐标、中心、宽度、DPR、缩放档位与形态，输出逻辑像素矩形；所有几何先在整数物理像素空间构建，实体与边框使用不重叠矩形，避免透明色重复叠加。实体与影线宽度沿用奇偶对齐规则，十字星保留一个物理像素。
- 主图 K 线渲染器与 Script OHLC Plot 都调用 `projectOhlc`，再经 `paintBarBatches`/公共矩形原语走现有 GPU / Canvas2D 绘制链路。主图保留市场涨跌判断、主题配色、缓冲池与投影缓存；Script Plot 保留逐 bar 配色与位移，按 `part:color` 汇聚矩形批次，`null` 部分跳过。
- 美国线绘制 high/low 竖线、左开盘短横线和右收盘短横线；极窄时退化为竖线。主图同时支持 `ohlc-bar` 形态并参与保留几何版本判断。
