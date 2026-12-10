<!-- 自适应成交量分布：自动明细周期、按 tick 分行、活动期实时关键价位与选择器分区。 -->

# 自适应成交量分布

SVP（交易时段成交量分布）与 PVP（周期成交量分布）共用 `volume-profile` 脚本库。本文记录这一轮把两者的明细粒度、价格分行、活动期画法与指标选择器分区改为自适应时确定的契约。

## 要解决的问题

改动前四件事都不自适应：

- **明细周期写死 1 分钟**。日线图统计 8 天分布要用 1 分钟明细，一次约 1.15 万根；用户把保留期数调大，或换到周线、月线，根数继续涨，取数变慢、明细上限逼近 `DEFAULT_INTRABAR_LIMIT`（十万）。而长周期图上 1 分钟明细对分布形状几乎没有贡献。
- **价格分行与品种精度脱节**。「行数」固定 120 行，同一行数在 0.01 与 0.1 报价单位的品种上，价格带高度差 10 倍；对标 TradingView 的「每行 tick 数」没有对应能力。
- **活动期没有关键价位**。POC/VAH/VAL 只在阶段走完后才出现，正在形成的阶段看不到价格带收敛过程；且原实现里活动期的背景矩形按「宽度」参数绘制，与阶段实际时间跨度不符。
- **SVP/PVP 混在内置指标区**。两者是自写脚本，需要单独分发，不应与内置指标共用同一个筛选分区。

## 决策

### 1. `Timeframe.auto` 是虚拟档位，不是 K 线周期

`auto` 登记在 `Timeframe` 枚举里，但**不是**可取的 K 线周期：`KLINE_PERIODS` 不含它，`requestPeriod` 不接受它，取数前由宿主解析成真实周期。

约束是硬性的：只在低周期请求（`securityLowerTf`）上有效；用在 `request.security` 上直接抛 `TypeError('周期 auto 只能用于 request.securityLowerTf')`。脚本侧 `requestAligner` 跳过「明细周期不得高于主图」的静态比较，因为解析后必然不高于主图。

不把 auto 做成脚本自己算周期，理由有二：脚本读不到连接器单页上限与宿主明细预算；周期解析是取数职责，放进脚本会让每个指标各自维护一张换算表。

### 2. 明细周期由「下限表 + 根数预算」两级决定

`resolveAutoDetail(主图周期, 窗口分钟, 根数预算)` 分两步：

1. **下限表**定「细到什么程度」，主图越长明细越粗：15 分钟内 → 1 分钟，1 小时内 → 5 分钟，4 小时内 → 15 分钟，日线内 → 1 小时，周线内 → 4 小时，更长 → 日线。
2. **预算兜底**：`ceil(窗口 / 明细周期)` 超过预算时，沿候选表逐档加粗，直到不超或已等于主图周期。

取舍原则与 TradingView 一致：**先保精度，窗口放不下就加粗明细，而不是砍掉要显示的期数**。因此周期越长、保留期数越多，明细越粗，实际取数反而更少。

返回的 `bars = min(预算, ceil(窗口 / 周期))`，由调用方当作明细总量使用。

### 3. 窗口与预算由脚本显式声明，缺一即错

`IndicatorBarsRequest` 增加两个字段：

| 字段 | 含义 | 校验 |
| --- | --- | --- |
| `calcLookbackMinutes` | 要覆盖的窗口（分钟），`auto` 必填 | 正整数 |
| `maxBars` | 明细根数预算，缺省 `DEFAULT_AUTO_DETAIL_BARS` = 20000 | 不小于 100 的整数 |

`auto` 缺 `calcLookbackMinutes` 时抛 `TypeError('周期 auto 必须同时给 calcLookbackMinutes')`。不设默认窗口，因为「默认覆盖多久」完全由指标的保留期数决定，宿主猜不出来。

默认预算取 20000：默认保留 8 期、按 1 分钟明细估算约需 1.2 万根，留一倍余量给保留期数翻倍的情形。

### 4. 声明期读不到的值，用窗口下限兜底

两个脚本的 Request 选项在**声明期**求值，那时拿不到 `timeframe.period`，也可能读到参数的默认值而非用户设定值。于是窗口一律按「下限」声明，真实单位在回调里按主图解析：

- SVP：`max(DETAIL_WINDOW_DAYS = 12, 保留期数 + 1) × 1440`。12 天覆盖默认 8 期所需 9 天。
- PVP：`max(12 × 1440, (保留期数 + 1) × 阶段数量 × 单位分钟)`；单位为 week 按 7 天、month 按 31 天、day/candle 按 1 天。

代价是窗口总是偏大一点。接受这个代价，因为窗口偏大只让明细更粗一档；偏小会直接丢掉要显示的期数。

### 5. 明细分页按连接器单页上限取数

`DEFAULT_INTRABAR_PAGE_LIMIT = 1000`：低周期明细只能按游标串行拉取（下一页依赖本页最早时间戳），单页太小会把一次覆盖数万根的请求拆成上百次往返。取 1000 是因为连接器单页上限就是 1000（MT5 连接器对 `limit > 1000` 返回 422），再大只会整页失败。

预算是「总量」，单页是「每页」；两者不再共用 `DEFAULT_REQUEST_BARS`（300）。

### 6. `syminfo.mintick` 透传宿主已解析的精度

链路：`session.instrument.tickSize` → `ScriptRequestContext.tickSize` → `RequestExecution.tickSize` → 脚本 `syminfo.mintick`。

三个约束：

- 只在宿主已解析出精度时出现，字段可选；脚本侧按 0 处理。
- **宿主不在读取路径上猜默认值**（不写 `?? 0.01` 之类），精度归品种描述。
- 脚本据此换算行数：`rows = (最高价 − 最低价) / (每行 tick 数 × tickSize)`，上下限 1..4000；未提供精度时退回固定 200 行的预算估算。

价格分行由此与品种精度绑定，同一「每行 4 tick」在 0.01 与 0.1 报价单位上得到不同的行数，视觉密度一致。

### 7. 活动期实时线与静态线分离

参数分两组：

| 组 | 参数 | 作用范围 |
| --- | --- | --- |
| 静态 | `showPoc` / `showVah` / `showVal` | 所有阶段的 POC/VAH/VAL 线 |
| 活动期 | `developingPoc` / `developingVah` / `developingVal` | 仅正在形成的阶段 |

活动期的线**只在对应静态线关闭时补画**（`developingPoc && !showPoc`）。同一价位画两条线没有意义，且会让 `line.delete` 的引用管理出现两份真相。

另加一条活动期价值区带：`developingVah && developingVal` 同时开启时，把 VAL~VAH 整段涂成带状（对标 TV 的「发展中 VA」），并用 `unshift` 放到直方条之前，避免盖住成交量。

### 8. 活动期每轮重算先撤销上一轮图元

活动期每根 K 线都重算，而图元预算 `MAX_DRAWING_COUNT = 2000`。原实现只在保存完成期时记录引用，活动期的图元无人回收：累计越过 2000 后，额度淘汰会**静默删掉最早的阶段**，表现为历史分布缺行或整期消失。

现在活动期在每轮重算前删除上一轮的 `boxes` 与 `lines`（`activeDrawings`），完成期仍按阶段 key 复用与精确回收。

### 9. 活动期背景矩形铺满阶段实际跨度

背景的语义是「这一期的时间跨度」，必须从阶段开盘铺到阶段结束。活动期没有结束边界，右端取最新一根明细的时间。直方条的宽度另由「宽度」参数控制。

原实现用 `left` 与 `left + 宽度` 画背景，背景宽度跟着直方条宽度走，与阶段跨度无关；参数调窄时背景缩成一条，调宽时溢出到下一期。

### 10. 保留期数优先于行数

`DRAWING_BUDGET = 2000` 是每阶段的图元上限约束（一期 ≈ 行数 × 2 + 1）。`resolveBudget` 的优先级：

1. 期数按用户设定保留；
2. 期数超预算时先折让行数，下限 `MIN_ROWS = 24`（再低看不出分布形状）；
3. 折让仍不够才削减期数。

这样设 30 期能看到 30 天，只是每档更粗；不会出现「设了 30 期只画 8 期、且不提示」的静默截断。

### 11. 明细乱序按阶段 key 归组

明细到达顺序不保证：增量执行、回滚历史、重复计算都会打乱顺序。原实现按相邻段切分（`groups[groups.length - 1]`），同一阶段被拆成多段后，靠后的段挤掉真实的旧阶段。

现在 `buildGroups` 先按阶段 key 建 Map、键升序输出、组内按时间升序，并在每次渲染前重建。

### 12. 运行时重建后的追加必须整段重放

脚本运行时被重建（参数、品种变化、请求声明阶段或失败恢复）后只有空状态。此时若只喂追加的尾根，逐 bar 累积的库状态（例如成交量分布明细）会从尾部开始，绘图增量又沿用旧 id，表现为分布断在半途。

判据是「没有可用回滚点」（`rewind === undefined`）：此时 `reset = true`、`start = 0`，消费端整体替换这一轮输出。

### 13. POC 标签按主图根数换算偏移

区分周线/月线阶段时 POC 线末端加文字标签（「周线POC」「月线POC」）。偏移 `POC_LABEL_BARS = 8` 根，按主图周期换算成毫秒。

不按阶段百分比算，因为文字在屏幕上的宽度相对 K 线密度稳定：同一句「周线POC」在 15 分钟图要 50 多根，在日线图不到 1 根，按百分比会随阶段长短漂移。

### 14. 选择器分区用显式 `panelSection`，不按来源推断

`IndicatorDefinition` / `IndicatorDescriptor` / 脚本声明增加 `panelSection?: 'indicators' | 'scripts'`，缺省由消费方决定进「指标」。SVP 与 PVP 声明 `'scripts'`。

不用「`source === 'script'` 就是自定义脚本」推断：内置指标里也有脚本实现的，来源标记分不出「随包分发的自写脚本」与「内置脚本指标」。分区判定改为 `documentIdentity === 'user' || panelSection === 'scripts'`。

这是可选的展示契约，缺省值不写进定义，避免在定义里固化第二份真相。

## 契约变更清单

| 位置 | 变更 |
| --- | --- |
| `plot-contracts` `Timeframe` | 新增 `auto`（虚拟档位） |
| `plot-contracts` `IndicatorBarsRequest` | 新增 `calcLookbackMinutes`、`maxBars` |
| `plot-contracts` | 新增常量 `DEFAULT_AUTO_DETAIL_BARS`、`DEFAULT_INTRABAR_PAGE_LIMIT` |
| `plot-contracts` `IndicatorMarketContext` | 新增可选 `tickSize` |
| `plot-contracts` / `core` `IndicatorDefinition` | 新增可选 `panelSection` |
| 脚本 API | 新增 `syminfo.mintick`；`securityLowerTf` 选项新增 `calcLookbackMinutes`、`maxBars` |
| `volume-profile` 库 `ProfileConfig` | 新增 `pocLabel`、`developingPoc/Vah/Val`、`rowTicks`、`tickSize` |

## 未覆盖的情形

以下是本轮明确没做的，评审与后续改动按此判断现状，不要误以为已修：

- **活动期 POC 标签未回收**：`pocLabel` 在活动期也会创建，但 `activeDrawings` 只记 `boxes` 与 `lines`，活动期的标签不在删除列表内；完成期的标签已纳入 `StageDrawings.labels`。
- **快照不含活动期图元**：`profileState` 的快照只序列化完成期的 `boxes`/`lines`/`labels`，回滚后 `activeDrawings` 置空，活动期按下一轮重算。回滚点落在活动期时，活动期图元的删除依赖下一次重算，而不是快照恢复。
- **与 TradingView 的发展中 VA/POC 仍有视觉差距**：TV 的价值区带在形成过程中带有渐变与边界强调，本实现的带状为单色填充；POC 实时线与 TV 的居中标签样式也不同。
