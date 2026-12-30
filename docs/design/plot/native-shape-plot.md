# Shape Plot

Shape 是共享 Plot 契约的一种图形（`kind: 'shape'`），沿用指标计算、`PlotCollector`/`projectPlots`、`IndicatorSeries`、价格范围投影和通用 Plot Layer；不存在独立的 Marker 状态、Layer 或脚本专用渲染链路。Shape、Char 与 Arrow 共用 `MarkerPlot`/`MarkerProjection` 的投影记录与绘制入口。

## 契约与默认值

- 共享契约 `packages/plot-contracts/src/shape.ts` 定义 12 种 `ShapeStyle`、5 种 `ShapeLocation` 和 6 种 `ShapeSize`；宿主将同一组枚举注入 QuickJS，编辑器从契约生成声明。
- 默认值只由契约组装器补齐（`collector.ts` 的 `createPlot`/`markerBase`）：`label` 缺省为名称、`visible` 默认 `true`、`offset` 默认 `0`、`size` 默认 `auto`、`Shape.style` 默认 `xcross`、标记 `location` 默认 `abovebar`、`text` 默认空串、`char` 默认 `★`；折线 `dash` 默认空数组、Histogram/Columns `baseline` 默认 0。原生指标投影与脚本采集器都调用同一组装器，不在消费端写兜底。
- 逐 bar 数据为 `{ value, color, textColor }`：颜色与文字色在生产端解析为最终 CSS 颜色；标记点必须逐点携带 `textColor`（`isMarkerPoint`），缺失即契约违约。
- 脚本 Shape/Char 接受布尔条件：`true` 收敛为 1，`false` 收敛为 `null`（na）；原生指标投影中布尔 `false` 记为 `NaN`。数据点缺省、`null` 或 `NaN` 表示不绘制；0 是合法数值，但相对定位（`abovebar`/`belowbar`/`top`/`bottom`）显式过滤 0，只有 `absolute` 把 `value` 当价格并保留 0。
- 样式、尺寸、字形、文字在调用参数中配置；图形与文字颜色可逐 bar 覆盖，文字支持换行。

## 采集与填充

`PlotCollector` 用有序条目集合保存列：按首次出现的 `name` 建立条目，`kind` 取调用处；同一 id 首次输出后种类固定，整列样式按字段签名逐项比较（虚线段展开，不序列化；逐 bar 颜色与 `textColor` 不进入整列签名）。颜色随数据点变化。

填充引用只在 `PlotCollector.collect` 与 `projectPlots` 两处校验，均调用 `validatePlotFills`；Plot Layer 不重复判定，只在投影缓存解析一次端点。

## 定位、范围与重放

- `abovebar`/`belowbar` 在应用 `offset` 后的目标 bar 上取 `high`/`low`（分时数据取 `price`），再按完整字形与文字包围盒避让；`top`/`bottom` 分别以内容区顶/底与标记间距定位；`absolute` 按价格投影。
- 只有价格定位的 Plot 参与数值轴范围与填充边界（`isPricePlot`）：Shape/Char 仅 `location === 'absolute'` 参与，Arrow 不参与；只有价格定位的 Plot 参与自动缩放。取消绘制阶段的无数值范围提前返回，使纯 Shape 指标仍能绘制。
- 字形与文字测量、锚点进入投影结果与保留几何缓存；滚动只重放坐标，行情、主题或缩放档位变化使屏幕投影失效并重建。投影结果按 kind 携带各自重放数据（矩形、字形、路径等），绘制端直接消费；Canvas 与 GPU 原语共享同一 Plot Layer。
- 尺寸以 CSS 逻辑像素表达，DPR 由画布变换统一处理；各档位尺寸见 `ShapeSize` 对照表，`auto` 使用固定基准尺寸。
