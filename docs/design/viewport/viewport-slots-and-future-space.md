# 视口槽位、未来区与指针缩放

## 横向几何

横向几何的唯一生产者是 `ScaleXStrategy.project(input)`（按视图策略），状态模块把每帧投影结果保存在 `ScaleXSnapshot`（`engine/scale/impl/scale_X/types.ts`）：`grid`、`scroll`、`domOffset`、`domScroll`、`scrollBounds`、`contentWidth`、`seriesWidth`、`viewportWidth`、`kWidth/kGap/kWidthPx`、`range/slotRange`、`centers/positions`、`timeShareGeometry` 与视图能力。

K 线/对比视图（`projectBars`）的派生规则：

- `gap = kGapFromKWidth(kWidth, dpr, gapRatio)`；`grid` 与 `kWidthPx` 来自 `createKLineSlotGeometry(kWidth, gap, dpr)`，`half = (kWidthPx - 1) / (2 * dpr)`。
- `count = min(2, dataLength)`；`firstCenter = slotWorldX(grid, count - 1)`，`lastCenter = slotWorldX(grid, dataLength - count)`；`physicalWidth = floor(width * dpr) / dpr`。
- `scrollBounds.min = count > 0 ? ceil(max(-width, firstCenter + half - physicalWidth) * dpr) / dpr : 0`；`scrollBounds.max = count > 0 ? floor((lastCenter - half) * dpr) / dpr : 0`。当 `min > max`（视图窄于两根实体）时把 `min/max` 都设为 `round(((min + max) / 2) * dpr) / dpr`，即已有数据居中。
- `scroll = clamp(input.scroll, min, max)`；数据索引范围 `range = { start: max(0, floor((scroll - origin)/step) - 1), end: max(0, ceil((scroll + width - origin)/step) + 1) }`（左右各扩一根用于渲染扩窗，`slotRange` 保留未夹取前的范围）。
- `domOffset = round(width)`；`domScroll = scroll + domOffset`；`seriesWidth = dataLength * grid.step`；`contentWidth = domOffset + seriesWidth + width`。
- `centers` 为当前 `range` 内各槽位的世界中心，`positions = center - half`；`worldAtIndex(index)` 与 `indexAtWorld(world)` 直接使用同一 `grid`。

数据至少两根时滚动范围保证视口内保留两根完整 K 线实体；数据不足两根时保留全部已有 K 线；视图窄于两根实体时按上述居中规则。右移至最大滚动量时倒数第二根数据槽位贴近视口左缘，其余视口宽度作为未来区；左侧 `domOffset` 与右侧 `viewportWidth` 各提供一屏 DOM 缓冲。内容宽度固定由 `contentWidth` 提交，不随滚动请求动态扩展；`ScaleXStrategy.latest` 在 `latest` 导航下用固定右侧留白 `LATEST_RIGHT_MARGIN_BARS = 10` 根槽位求最新端位置。分时与五日分时使用各自的交易时段几何，不增加 K 线未来槽位，详见 [分时几何与横向平移](../timeshare/timeshare-geometry-and-pan.md)。

## 时间标签与消费

时间轴是帧级时间语义的纯消费层，不按槽位逐格扫描：

- **共享时间入口**：`foundation/time` 的 `frameTimeTicks` 按 `TimeProjection`（`logicalToTime` / `timeToLogical`）生成刻度；`createSeriesTimeProjection` 用真实行情时间在槽位间插值，两端按常规槽距外推，因此过去留白、真实行情与未来留白的坐标与标签同一套规则。
- **刻度口径**：单位由周期决定（分钟/小时 → `day`，日线 → `month`，周/月/季/年 → `year`）；`projectFrameTimeTicks` 在帧准备阶段把可见槽位范围与绘图宽度转成 `timeTicks`，`ChartRenderer.prepareFrameData` 每帧只投影一次，Overlay 帧复用缓存。刻度数量由轴宽决定（`resolveTimeTickTarget` 取 `[3, 8]`），不随可见槽位数增长；详细契约见 [时间轴刻度的唯一入口](../rendering/time-axis-ticks.md)。
- **网格线**：`gridLines` 用同一引擎按历史可见区间取 `day` / `month` 边界并叠加序列起点分隔线；分钟周期且启用市场交易日分隔时改用交易日虚线，未来留白不产生纵线。
- **十字线与绘图锚点**：十字线通过 `FrameCoordinates.logicalToTime` 取时间；绘图锚点时间签使用锚点保存的绝对时间；两者与刻度共享同一槽位时间。
- **不依赖交易日历**：trading-calendar 能力保留给外部使用，时间轴与网格不消费它；周末/节假日槽位显示按常规槽距推导的日期。分时/五日使用交易时段和交易日标签，不受此规则影响。

## 导航边界与指针缩放

- 可导航范围由 `scrollBounds` 限制，过去和未来槽位参与十字线与指针缩放计算；拖拽、程序平移、缩放、数据缩减、尺寸变化都经过同一 `ScaleXStrategy.project` 与视口命令，不在消费者处修正边界。
- 缩放规则只有一条：鼠标下的连续槽位坐标在缩放前后保持不变。网格由 `origin + index * step` 定义；`zoomSlotGrid(before, after, scrollLeft, pointerX)` 用 `(scrollLeft + pointerX - before.origin) / before.step` 算出锚点槽位，再求目标滚动量 `after.origin + slot * after.step - pointerX`。若解超出 `scrollBounds`，只把滚动量夹到最近边界，允许锚点偏移；计算不对鼠标坐标或滚动量预先取整，物理像素取整只发生在网格派生和显示中心对齐阶段。
- 整数槽位经 `slotIndexAt(grid, worldX)` 取最近中心；负索引表示首根之前，超过末尾表示未来槽位；所有缩放入口（拖拽、滚轮、按钮、双指、范围预置）共用同一变换。控制器在写入前算清目标缩放级别、分时槽宽与滚动量并在同一 `batch` 提交，避免通知延迟读取旧几何。
- DOM 的 `scrollLeft` 非负且是屏幕坐标，不是世界坐标边界；世界过去区由 `domOffset`（一屏宽度）映射到正 DOM 偏移，未来由 `contentWidth` 容纳。历史前插通过 `historyPrepended` 平移 `slots` 槽位而非读取像素几何；实时行情更新不自动改动导航。
- 数据渲染索引范围保持非负；整屏过去区域得到空数据区间。空槽位不绘制 K 线、没有 tooltip；十字线、刻度与时间轴仍显示投影推导的日期。
