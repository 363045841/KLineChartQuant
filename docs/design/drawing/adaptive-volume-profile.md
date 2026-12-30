<!-- 自适应成交量分布：自动明细周期、tick 行布局、活动期实时线与预算回收契约。 -->

# 自适应成交量分布

本文规定 SVP（交易时段成交量分布）与 PVP（周期成交量分布）共享脚本库的当前契约；不覆盖 TradingView 像素级视觉对齐。两者由 `packages/script/scripts/svp.ts`、`pvp.ts` 通过 `packages/script/scripts/libraries/volume-profile.ts` 实现，Core 只提供公共脚本 API、请求取数、市场时段与主题解析。

## 自动明细周期

`auto` 是独立于 `KLinePeriod` 的虚拟明细调度值（`AUTO_PERIOD = 'auto'`），不进入 `parseKLinePeriod` 的取值域：

- `input.timeframe` 只列规范周期（`periodInput: { scope: 'explicit' | 'capability', allowAuto: false }`）；`input.detailTimeframe` 额外允许 `auto`（`allowAuto: true`），省略 options 时由宿主按当前品种能力声明解析选项。
- `request.security` 的周期参数为 `KLinePeriod`；`request.securityLowerTf` 接受 `KLinePeriod | 'auto'`，`auto` 只允许用于 `lower_tf`。
- `IndicatorBarsRequest` 是判别联合：`PeriodIndicatorBarsRequest` 使用 `timeframe + calcBarsCount`；`AutoIndicatorBarsRequest` 使用 `timeframe: 'auto' + calcLookbackMinutes` 和可选 `maxBars`。`auto` 缺 `calcLookbackMinutes`、或显式周期携带 `calcLookbackMinutes` / `maxBars` 都在请求声明阶段拒绝。
- `requestAligner` 对 `timeframe === 'auto'` 跳过静态的“明细周期不得高于主图”比较；宿主解析结果必然不高于主图。显式周期仍按 `compareKLinePeriod` 校验。

`resolveAutoDetail(mainPeriod, availablePeriods, lookbackMinutes, maxBars)`（`engine/calculation/market/impl/autoDetail.ts`）是唯一解析入口：

1. **下限表**：主图名义分钟数 `<= 15` → 1 分钟；`<= 60` → 5 分钟；`<= 240` → 15 分钟；`<= 1440` → 1 小时；`<= 10080` → 4 小时；更长周期 → 日线。下限不超过主图自身周期。
2. **根数预算**：候选来自 `MarketDataService.supportedBarPeriods`，限定在 `[下限, 主图周期]` 且按周期粗细排序。从最细档开始逐档加粗，直到 `ceil(lookbackMinutes / 周期分钟) <= budget` 或到达主图周期；最粗档仍超预算时打印覆盖不足提示并返回预算内根数，不静默截断窗口。
3. 默认预算为 `DEFAULT_AUTO_DETAIL_BARS = 20000`；宿主最终预算仍受 `DEFAULT_INTRABAR_LIMIT = 100000` 限制。没有可用候选档位时抛出异常。

## 声明期窗口与明细分页

Request 选项在脚本声明期求值，此时读不到真实主图周期，参数也可能仍是默认值，因此窗口按“下限”声明，真实阶段单位在 `onBar` 运行时按主图解析：

- SVP：`calcLookbackMinutes = max(DETAIL_WINDOW_DAYS = 12, keepPeriods + 1) * 1440`。显式明细周期时换算为 `calcBarsCount`。
- PVP：`max(12 * 1440, (keepPeriods + 1) * periodCount * unitMinutes)`；阶段单位 `auto` 在声明期按最粗的月估算（月 31 天、周 7 天、日/K 线 1 天），运行时按主图周期拆分（`mainMinutes >= 1440 ? 'month' : 'week'`）。
- 明细页大小取 `session.instrument.capabilities.bars.maxBarsPerRequest`，未声明或非正时使用 `DEFAULT_REQUEST_BARS = 300`。`lower_tf` 只能按时间游标串行翻页；预算约束总根数，页大小约束单次请求。脚本参数「明细根数上限」默认 20000、范围 1000–100000，经 `maxBars` 或 `calcBarsCount` 进入请求。

## tick 行布局

链路为 `session.instrument.tickSize` → `IndicatorMarketContext.tickSize` → `RequestExecution.tickSize` → 脚本 `syminfo.mintick`。只有宿主解析出有效精度时才携带；脚本侧缺省按 `0` 读取，宿主不在读取路径猜默认值。

`volume-profile` 的 `resolveRows` 是唯一行数计算：选择「每行 tick 数」时按该阶段自身 `high - low` 换算 `round((top - bottom) / (rowTicks * tickSize))`，结果压到 `1..4000`；缺少或非法 `tickSize` 时直接抛出 `TypeError`，要求切回「行数」，不退化为固定行数。选择「行数」时直接使用用户设定值并压到 `1..4000`。

## 分期、预算与活动期

- `collectProfile` 在写入端按时间升序维护 `profileBars`：常见尾部追加，乱序二分插入；同一主图 bar 重算先截断 `time >= cutoff` 的明细。分组只在渲染时一次线性扫描相邻 `key`，不维护阶段镜像数组。
- `fitLayout` 按 `keep` 截取最近自然期（`mergeStageGroups` 将相邻自然期合并为阶段）；每期成本 `rows * 2 + 2`。超过 `maxBoxesCount` 时先按比例折让行数（下限 `MIN_ROWS = 24`），仍超预算则从最早阶段开始整期削减；只剩一期时把行数压到预算允许的最小值。因预算削减期数时通过 `console.info` 记录保留数量；绘制循环使用 `profile.up.length`，与预算同一份布局。
- 直方条宽度为阶段跨度的 `width%`，并封顶 `MAX_WIDTH_BARS = 80` 根主图周期；`side` 决定贴左或贴右一侧生长。背景框始终覆盖阶段时间跨度 `first.time..last.end`，活动期右端取最新一根明细时间。
- 活动期价值区带仅在 `active && developingVah && developingVal` 时绘制，使用 `@token:volumeProfile.valueAreaBand`；直方条按价值区内外选择 `valueAreaUp/Down` 与 `up/down` Token。
- 静态线与实时线分离：`showPoc` / `showVah` / `showVal` 控制所有阶段的静态线；`developingPoc` / `developingVah` / `developingVal` 只在活动期且对应静态线关闭时补画（`developing && !show`），避免同一价位重复绘制与删除引用管理分叉。参考线向右延长时在后续第一根触及价格的明细处停止。
- 完成期与活动期共用 `stageDrawings`（`boxes` / `lines` / `labels`）引用表。活动期每轮重算及新完成阶段都先 `deleteStage(key)`；保留期裁剪按 `renderedStages` 与 `stageDrawings` 精确回收。库的 `profileState` 检查点包含明细、完成阶段集合及包含活动期的全部绘图引用，回滚后与完成期一致恢复。
- PVP 在阶段单位为周或月时给 POC 线末端添加文字标签（`周线POC` / `月线POC`），偏移为 `POC_LABEL_BARS = 8` 根主图 K 线换算的毫秒数；标签偏移按主图根数而不是阶段百分比。

## 运行时重建与检查点

脚本运行时会话（`packages/script/src/execution/session/impl/createScriptExecutionSession.ts`）以 `rewind` 检查点判断能否增量续算：

- `change.kind === 'reset' | 'replace'`：重设运行时并整段重放（`reset = true`，`start = 0`）。
- `change.kind === 'append'` 且 `rewind === undefined`（运行时刚重建，例如参数、品种变化、请求声明阶段失败恢复）：整段重放并输出整体替换，不把逐 bar 累积状态从尾根开始。
- 只有在末根发生修订且存在 `rewind` 时回滚到检查点，仅重算末根。
- 库通过 `defineLibrary(name, members, { checkpoint(), rollback(state) })` 参与检查点；`volumeProfile` 检查点格式非法时显式报错。

## 非目标

不与 TradingView 做像素级对齐：发展期价值区带使用单色低透明度填充，POC 实时线保持本项目既有样式；分布统计基于低周期 K 线区间近似，不等价于逐笔成交或真实买卖量。
