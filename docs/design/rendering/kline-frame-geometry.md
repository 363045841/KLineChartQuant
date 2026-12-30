# K 线帧几何与屏幕投影

## 帧级中心点

`ScaleXStrategy.project(input)` 是横向几何的唯一生产者，输出 `ScaleXSnapshot`：`grid`、`centers`、`positions`、`kWidthPx`、可见范围与滚动边界。`ChartRenderer` 在帧准备阶段直接把快照的 `centers / positions / kWidthPx` 带入 `FrameContext` 与 `RenderContext`。

- K 线槽位中心由 `createKLineSlotGeometry(kWidth, gap, dpr)` 的 `grid.origin`、`grid.step` 与交易序号计算；`positions[i] = centers[i] - (kWidthPx - 1) / (2 * dpr)`。
- 分时中心由交易时段槽位的固定整数物理像素网格或比例回退网格计算（见 `../timeshare/timeshare-geometry-and-pan.md`）。
- `kLineCenters` 是一帧内所有横向位置、十字线命中/吸附、折线/指标、标记、列槽界与月份/日界线的共享基准；`kLinePositions` 只作为由中心点派生的兼容字段保留。
- 视口滚动通过交互命令进入 `viewportState`，不再接收原生 DOM `scroll` 事件；`ChartRenderer` 在绘制帧内把派生 `domScroll` 单向写回 DOM。指标异步计算只影响指标投影版本，不阻止滚动帧重绘。

## 屏幕投影与物理像素

世界 X 到屏幕 X 的统一投影为：

```ts
Math.round(worldX * dpr - scrollLeft * dpr) / dpr
```

先换算到物理像素再相减并只取整一次；不对世界坐标与滚动量分别取整，也不对 `worldX - scrollLeft` 的逻辑像素结果取整。`Canvas2D`、交互坐标、列槽界、矩形柱体、标记与 WebGPU 上传前的 CPU 几何都使用同一规则。

- `ScaleXSnapshot.centers` 保存“按当前滚动对齐到物理像素的世界坐标”，渲染或交互再减去 `scrollLeft`（或由原语 `offsetX` 统一扣除），得到与上述公式一致的屏幕位置。
- 柱体批次在 CPU 双精度空间把世界矩形左右投影到物理像素列；`kWidthPx` 在物理像素空间量化，`projectBarPrimitives` 输出逻辑像素矩形。GPU 顶点着色器不接收大世界坐标与 `scrollLeft` 的减法，矩形实例已是小的视口局部坐标；数据空间折线由 `DataTransform` uniform 还原（仅在调用方提供变换时），顶点着色器使用 `highp float`。
- `projectWorldRectToScreen` 用同一投影对齐左右边界并保证至少一个物理像素宽度，作为工具函数供缓存与测试核对宽度。
- 公共原语契约把横向偏移挂在图元上（`offsetX`），由 Scene 与后端统一扣除；数据空间路径依赖 `DataTransform`，当前 `ChartRenderer` 的 Pane 上下文不提供该变换（`dataTransform: undefined`），常规图表帧使用屏幕空间路径；后端与 Plot 仍接受显式传入的 `DataTransform`。
- `kWidthPx` 只用于蜡烛与 OHLC 实体宽度；Columns 消费帧级 `slotGrid`，不从蜡烛实体反推柱宽或影线几何。

## 实体、量柱与影线宽度

蜡烛几何由 `projectOhlc` / `projectCandle` 在物理像素空间生成，再通过矩形批次投影到屏幕。

- 影线按缩放级别选择固定物理宽度：缩放级别 `< 10` 为 1 物理像素，`>= 10` 为 2 物理像素；不随 DPR 增粗，缩小时切回 1px。
- 实体宽度由 `fitBarWidthPx(availableWidthPx, wickWidthPx)` 取与影线同奇偶的宽度：不小于影线宽度，并与影线宽度保持相同奇偶；体积不足时至少等于影线宽度。
- 实体与影线共用同一中心 `center`（`calcBarLeftPx(centerPx, widthPx) = centerPx - floor(widthPx / 2)`）；影线始终为 1 或 2 物理像素宽，实体宽度统一、同帧一致。
- 实体与影线的高度、最小高度（1 物理像素）与上下边界都在整数物理像素空间计算；输出给公共原语的矩形再按 DPR 换算为逻辑像素。Border 的 1px 边框与空心实体同样按物理像素设计。
- 缩放级别进入蜡烛与 Plot 的投影缓存版本，即使 `kWidthPx` 未变化，跨越第 10 级影线档位也会重新生成实体与影线几何。
- 分时槽位布局独立：`resolveSessionSlotPhysicalGrid` 在 `axisWidthPx >= sessionSlots` 时取 `unitPx = floor(axisWidthPx / sessionSlots)` 并把余量均分到左右偏移；不足时回退为等分比例槽距。

## 间距与密度

`kGapFromKWidth(kWidth, dpr, gapRatio)` 是 K 线与对比视图的间距规则：

- 若 `calcKWidthPx(kWidth, dpr) <= 1`（实体退化为 1 物理像素竖线），间距为 0；
- 否则间距为 `Math.max(0, kWidth * gapRatio)`。密度系数来自 `settings.klineDensity` 的唯一映射（紧凑 0.3 / 标准 0.6 / 宽松 0.9）。
- `getPhysicalKLineConfig` 中 `unitPx = (kWidth + kGap) * dpr`、`startXPx = kGap * dpr` 保留小数，槽距不按物理像素取整；连续缩放动画依赖小数槽距。
- 密度只影响槽距，不参与实体/影线奇偶校正，也不改变实体宽度档位；密度改变经 `viewportGeometry$` 进入 `ScaleXInput`，所有渲染、交互和缩放共享同一 `grid`。
- 切换密度不补偿滚动锚点：世界滚动量保持，可见 K 线允许一次性横向重排；缩放锚点只由 `ChartZoomController` 负责。间距改变后的缩放仍优先保持鼠标连续槽位，仅在可见数据边界处修正滚动。
- 连续槽距投影到物理像素后，相邻显示中心距离可能相差 1 物理像素；这是槽位像素对齐结果，不作为 Columns 的留白规则。

## Columns 槽位填充

- `RenderGeometryContext.slotGrid` 来自帧级横轴投影，不从蜡烛渲染结果反推。
- 第 `i` 根柱占据时间槽位 `[i - 0.5, i + 0.5]`。每次重放先按当前滚动投影左右槽界到物理像素，再取整数槽宽。
- 槽宽大于 2 物理像素时左右各内缩 1 物理像素，相邻柱之间固定留 2 物理像素；小数槽宽余量由柱宽吸收，不要求 Columns 宽度为奇数或匹配影线档位。
- 槽宽不超过 0 不绘制；1–2 物理像素的窄槽取消留白。
- 槽界每帧按屏幕投影计算，不缓存已取整宽度再平移，避免小数槽距累积成空隙误差。
- `size` 不控制 Columns 宽度；Histogram 使用固定像素宽度，主图蜡烛、密度派生和连续缩放规则保持独立。

## 分时与副图

分时视图不会自动创建成交量或其他指标副图；用户启用且声明支持分时的指标保留实例、pane 与布局配置。副图实例分别保存 `instanceId`、`paneId`、canonical `indicatorId` 与 `ordinal`：`instanceId` 供 API 增删改，`paneId` 供布局、渲染器和 StateStore 绑定，`indicatorId` 只表达指标能力，`ordinal` 只用于显示或排序；新增副图生成独立 UUID 身份，不通过拼接指标名称与编号推断语义。

## 兼容性与范围

`RenderContext.kLinePositions` 保留给旧绘图接口读取，但由 `kLineCenters` 派生，不再作为中心点来源；K 线实体、Plot、Columns、轴标签与交互都以 `kLineCenters`/`slotGrid` 为准。相关实现位于 `engine/scale/impl/scale_X/scaleXStrategies.ts`、`engine/viewport/klineConfig.ts`、`engine/viewport/slotGrid.ts`、`engine/renderers/barGeometry/` 与 `engine/plots/impl/columnGeometry.ts`。
