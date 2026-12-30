# Pane 价格范围收集

`ChartRenderer.collectPanePriceRanges` 在可见范围更新后执行，将输入读取、范围决策、帧结果发布和业务状态提交分开。范围决策纯策略集中在 `engine/frame/impl/panePriceRange.ts`。

## 收集阶段

1. `preparePanePriceRangeInputs` 读取模式、比较投影与轴状态；比较激活与比较投影每帧计算一次；足迹价格范围在缓存帧跳过（`null`），指标输出极值按轴惰性读取（同帧同轴一次）。
2. `resolveFramePanePriceRanges` 逐 Pane 构造帧上下文，收集该 Pane 可见绘图范围并按轴分组；逐轴计算主投影（basis）、按口径筛选来源、调用 `computeAutoRange` 与 `resolvePanePriceRange`。只返回各轴最终范围、基准价与待初始化手动范围，不修改 frame 或内核。
3. `applyPanePriceRangeFrame` 把比较激活/投影与 `panePriceRanges` 写入帧上下文，供轴范围、百分比基准和比较折线消费。
4. `initializePendingManualRanges` 是唯一业务状态写入边界：收集本帧待回填的手动范围，循环结束后通过 `axisState.actions.seedManualRanges` 一次快照提交非空集合（只写仍为手动且 `range === null` 的轴）。

缓存帧（Overlay 复用上一帧几何）仍执行范围决策与比较投影计算，但不读取指标输出与足迹、不初始化手动范围；运行时 Y 轴投影只在非缓存帧的 `applyPanePriceRange` 中写入 `PriceScale.setBasePrice/setRange`。决策阶段不修改内核或运行时轴。

## 自动口径与来源

`rangeMode` 决定哪些来源参与轴范围；`manual` 是关闭「自动」后的状态：

| 模式 | 界面文案 | 参与轴范围的来源 |
|------|----------|------------------|
| `all` | 全部数据 | 主投影 + 指标极值 + 足迹 + 可见绘图（按各自条件） |
| `bars` | 仅缩放价格图表 | 只取主投影（价格轴是可见 K 线） |
| `ratio` | 固定 K 线占比 | 只取主投影，按 `PRICE_AXIS_RATIO_SHARE`（0.7）向上下留白 |
| `manual` | 手动 | 不拟合，停在切换时保存的范围 |

- `all` 的附加来源：指标极值仅在价格序列轴且当前模式 `useIndicatorScheduler` 时并入；足迹仅在价格序列轴且比较未激活时并入；绘图范围按轴并入。
- `bars`/`ratio` 只对当前模式按可见 K 线定轴的主价格轴开放（`ChartModeHandler.fitsPriceBars`）；其余轴只有 `all`/`manual`。可用集合由 `availablePriceRangeModes(fitsPriceBars)` 下发，设置与命令校验共用。没有主投影时自动范围退化为贡献并集；没有有效数据时返回 `null`，不生成 `0~100` 默认范围。
- `manual` 的初始化按 `all` 求一次：没有已保存范围时，首帧用全并口径结果回填为手动范围并标记初始化；之后只接受平移与缩放对已初始化手动范围的写入。比较激活时价格序列主投影取比较投影并使用其 `basePrice`。

## 可见绘图范围

`ChartRenderer.collectPaneDrawingRanges` 在范围收集阶段从 `DrawingStore.getVisibleByPane(..., 'committed', 'all')` 读取正式绘图（含脚本/指标输出与用户绘图），按 `resolveDrawingRenderAxis` 分组：

- 带 `ownerId` 的指标绘图并入所属指标轴；
- 用户绘图只在其 Pane 的轴没有数据对象（纯绘图 Pane）时参与；存在行情/指标对象的 Pane 跳过用户绘图，避免拖动图元牵动价格窗口。

每组调用 `computeDrawingPriceRange`：统一复用绘图帧投影的 `resolveVisibleDrawing`（`renderContextDrawingFrame` 经公共坐标服务解析锚点并做时间范围裁剪），通过 `DrawingTypeRegistry.extent` 与 `intersectsDrawingRange` 判断横向交集，再按形状几何 `priceRange`（若无则非垂直锚点价格）汇总上下界。绘制与价格范围共享同一锚点解析、坐标缓存、形状定义与裁剪余量，不另建时间窗口算法；Plot 层只计算 Plot 范围，不持有绘图范围算法或时间轴参数。

## 可见区间极值索引

价格轴的自适应范围需要当前可见窗口的极值，不能退化成全序列极值。`queryPlotBounds`（`engine/plots/impl/plotBoundsIndex.ts`）把每根 Plot 的值列按 128 根一块预聚合，块表只存下界、上界与是否有值。

- 查询时首尾两个不完整的块逐根扫描，中间整块直接合并；结果与逐根扫描一致：普通值列跳过非有限值；OHLC 只要存在点就参与且 `low`/`high` 非有限时原样传播 NaN；Histogram/Columns 的 `baseline` 在 `plotValueBounds` 中并入。
- 索引按 Plot 对象缓存（`WeakMap`），并在数据长度变化时重建；每次重新收集都会生成新的 Plot 对象，纯滚动期间对象不变，因此不重建索引。
- `ChartIndicatorManager.updateVisibleRangeForFrame` 在可见区间未变化时早退；索引只在跨 bar 的滚动帧上查询。索引不进入指标契约，指标仍只输出逐 bar 的值列。
