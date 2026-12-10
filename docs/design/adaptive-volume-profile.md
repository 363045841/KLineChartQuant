<!-- 自适应成交量分布：自动明细周期、按 tick 分行、活动期实时关键价位与选择器分区。 -->

# 自适应成交量分布

SVP（交易时段成交量分布）与 PVP（周期成交量分布）共用 `volume-profile` 脚本库。本文记录把两者的明细粒度、价格分行、活动期画法与指标选择器分区改为自适应时确定的契约。

## 要解决的问题

改动前四件事都不自适应：

- **明细周期写死 1 分钟**。日线图统计 8 天分布要用 1 分钟明细，一次约 1.15 万根；用户把保留期数调大，或换到周线、月线，根数继续涨，取数变慢、明细上限逼近 `DEFAULT_INTRABAR_LIMIT`（十万）。而长周期图上 1 分钟明细对分布形状几乎没有贡献。
- **价格分行与品种精度脱节**。「行数」固定 120 行，同一行数在 0.01 与 0.1 报价单位的品种上，价格带高度差 10 倍；对标 TradingView 的「每行 tick 数」没有对应能力。
- **活动期没有关键价位**。POC/VAH/VAL 只在阶段走完后才出现，正在形成的阶段看不到价格带收敛过程；且原实现里活动期的背景矩形按「宽度」参数绘制，与阶段实际时间跨度不符。
- **SVP/PVP 混在内置指标区**。两者是自写脚本，需要单独分发，不应与内置指标共用同一个筛选分区。

## 决策

### 1. `auto` 是明细档位，不是 K 线周期

`Timeframe` 仍是脚本周期取值的唯一表，但 `auto` 只允许出现在低周期请求里：

- `KLineTimeframe = Exclude<Timeframe, 'auto'>` 与 `KLINE_TIMEFRAMES` 表示真实周期；`KLINE_PERIODS` 仍不含 `auto`。
- `request.security` 的周期参数类型是 `KLineTimeframe`，运行时再拒绝一次；`request.securityLowerTf` 接受 `Timeframe`。
- 参数面板拆成两个入口：`input.timeframe` 只列真实周期，`input.detailTimeframe` 额外提供「自动」。这样普通周期下拉不会出现 `auto`。
- `requestAligner` 跳过「明细周期不得高于主图」的静态比较，因为 `auto` 解析后必然不高于主图；比较使用 `Timeframe.auto` 常量，不再是字符串字面量。

不把 auto 做成脚本自己算周期，理由有二：脚本读不到连接器单页上限与宿主明细预算；周期解析是取数职责，放进脚本会让每个指标各自维护一张换算表。

### 2. 明细周期由「下限表 + 根数预算」两级决定

`resolveAutoDetail(主图周期, 窗口分钟, 根数预算)` 分两步：

1. **下限表**定「细到什么程度」，主图越长明细越粗：15 分钟内 → 1 分钟，1 小时内 → 5 分钟，4 小时内 → 15 分钟，日线内 → 1 小时，周线内 → 4 小时，更长（月/季/年）→ 日线。
2. **预算兜底**：`ceil(窗口 / 明细周期)` 超过预算时，沿候选表逐档加粗，直到不超或已等于主图周期。

周期宽度只由 `timeframeSeconds` 解释，`autoDetail` 复用 `periodMs`，不再维护第二张「周期 → 分钟」表；季线、年线也走同一张下限表，不再抛「不支持的主图周期」。

取舍原则与 TradingView 一致：**先保精度，窗口放不下就加粗明细，而不是砍掉要显示的期数**。最粗档位仍超预算时打印覆盖不足的提示，不静默截断。

### 3. 请求是判别联合，窗口与根数不混用

`IndicatorBarsRequest` 拆成两种形态：

| 形态 | 必填 | 说明 |
| --- | --- | --- |
| `{ timeframe: 'auto' }` | `calcLookbackMinutes`，可选 `maxBars` | 宿主解析周期；脚本只声明要覆盖的窗口 |
| `{ timeframe: KLineTimeframe }` | `calcBarsCount` | 显式周期，按该周期的根数取数 |

`auto` 缺 `calcLookbackMinutes`、或在显式周期上给 `calcLookbackMinutes` / `maxBars`，都在请求声明阶段直接拒绝。不再出现「把分钟值写进 `calcBarsCount`」的语义漂移。

### 4. 声明期读不到的值，用窗口下限兜底

两个脚本的 Request 选项在**声明期**求值，那时拿不到 `timeframe.period`，也可能读到参数的默认值而非用户设定值。于是窗口一律按「下限」声明，真实单位在回调里按主图解析：

- SVP：`max(DETAIL_WINDOW_DAYS = 12, 保留期数 + 1) × 1440`。12 天覆盖默认 8 期所需 9 天。
- PVP：`max(12 × 1440, (保留期数 + 1) × 阶段数量 × 单位分钟)`。自动单位可能落到周或月，声明期按最粗的月估下限；月按 31 天、周按 7 天、日/K 线按 1 天。

代价是窗口总是偏大一点。接受这个代价，因为窗口偏大只让明细更粗一档；偏小会直接丢掉要显示的期数。

### 5. 明细分页按品种声明的连接器上限取数

单页根数取 `session.instrument.capabilities.bars.maxBarsPerRequest`，未声明时沿用 `DEFAULT_REQUEST_BARS`。低周期明细只能按游标串行拉取（下一页依赖本页最早时间戳），单页太小会把一次覆盖数万根的请求拆成上百次往返。

预算是「总量」，单页是「每页」；两者不再共用同一个常量，也不在脚本层硬编码连接器上限。

### 6. `syminfo.mintick` 透传宿主已解析的精度

链路：`session.instrument.tickSize` → `ScriptRequestContext.tickSize` → `RequestExecution.tickSize` → 脚本 `syminfo.mintick`。

三个约束：

- 只在宿主已解析出精度时出现，字段可选；脚本侧按 0 处理。
- **宿主不在读取路径上猜默认值**（不写 `?? 0.01` 之类），精度归品种描述。
- 脚本据此换算行数：`rows = (最高价 − 最低价) / (每行 tick 数 × tickSize)`，上下限 1..4000。选了 tick 布局但宿主没有精度时直接报错，要求切回「行数」，不退化成固定行数。

价格分行由此与品种精度绑定，同一「每行 4 tick」在 0.01 与 0.1 报价单位上得到不同的行数，视觉密度一致。

### 7. 活动期实时线与静态线分离

参数分两组：

| 组 | 参数 | 作用范围 |
| --- | --- | --- |
| 静态 | `showPoc` / `showVah` / `showVal` | 所有阶段的 POC/VAH/VAL 线 |
| 活动期 | `developingPoc` / `developingVah` / `developingVal` | 仅正在形成的阶段 |

活动期的线**只在对应静态线关闭时补画**（`developingPoc && !showPoc`）。同一价位画两条线没有意义，且会让 `line.delete` 的引用管理出现两份真相。

活动期价值区带（`developingVah && developingVal`）使用专用低透明度 token `volumeProfile.valueAreaBand`，与直方条实色分离，不再遮挡 K 线。

### 8. 活动期与完成期共用一套图元回收

活动期每根 K 线都重算，而图元预算上限是 2000。原实现只在保存完成期时记录引用，活动期图元无人回收：累计越过上限后，额度淘汰会**静默删掉最早的阶段**。

现在完成期与活动期都存进同一份 `stageDrawings`（含 `boxes` / `lines` / `labels`）。活动期在每轮重算前 `deleteStage(key)`，新完成的期也先删掉上一轮的活动图元再重建；快照同样包含活动期，回滚后与完成期一致恢复。

### 9. 活动期背景矩形铺满阶段实际跨度

背景的语义是「这一期的时间跨度」，必须从阶段开盘铺到阶段结束。活动期没有结束边界，右端取最新一根明细的时间。直方条的宽度另由「宽度」参数控制。

### 10. 行数只算一次，预算按真实行数分配

`resolveRows` 是唯一一次行数计算：tick 布局按该期自己的真实高低价换算，行布局直接用用户设定值，统一压到 1..4000。

`fitLayout` 先按每期真实行数求和；超过指标声明的 `maxBoxesCount` 时先折让行数（下限 `MIN_ROWS = 24`），折让仍不够才从最早一期开始削减期数，并打印保留期数。绘制循环遍历 `profile.up.length`，与预算使用同一个值，不再出现「预算用一个数、绘制用另一个数」。

直方条宽度保留百分比参数，但按主图根数封顶（`MAX_WIDTH_BARS = 80`），周/月阶段不会宽到盖住相邻期。

### 11. 明细在写入端保持有序

明细到达顺序不保证：增量执行、回滚历史与重复计算都会打乱顺序。`collectProfile` 现在按时间有序插入（常见路径直接追加，乱序时二分定位），分组只看相邻阶段 key 是否相同。

整个库不再维护 `stageGroups` 镜像：分组在渲染时一次线性扫描得到，截断、分组与触价都消费同一份有序数组。

### 12. 运行时重建后的追加必须整段重放

脚本运行时被重建（参数、品种变化、请求声明阶段或失败恢复）后只有空状态。此时若只喂追加的尾根，逐 bar 累积的库状态（例如成交量分布明细）会从尾部开始，绘图增量又沿用旧 id，表现为分布断在半途。

判据是「没有可用回滚点」（`rewind === undefined`）：此时 `reset = true`、`start = 0`，消费端整体替换这一轮输出。

### 13. POC 标签按主图根数换算偏移

区分周线/月线阶段时 POC 线末端加文字标签（「周线POC」「月线POC」）。偏移 `POC_LABEL_BARS = 8` 根，按主图周期换算成毫秒；阶段单位到 `timeOpen` 的写法保持 `D` / `W` / `M`。

不按阶段百分比算，因为文字在屏幕上的宽度相对 K 线密度稳定：同一句「周线POC」在 15 分钟图要 50 多根，在日线图不到 1 根，按百分比会随阶段长短漂移。

### 14. 选择器分区只有一个非默认值

`IndicatorPanelSection = 'scripts'`：缺省进「指标」，声明 `'scripts'` 进「用户自定义脚本」。用户脚本无论声明什么都进自定义脚本区，两个分区互斥。

不用「`source === 'script'` 就是自定义脚本」推断：内置指标里也有脚本实现的，来源标记分不出「随包分发的自写脚本」与「内置脚本指标」。

## 契约变更清单

| 位置 | 变更 |
| --- | --- |
| `plot-contracts` `Timeframe` | 新增虚拟档位 `auto`；新增 `KLineTimeframe` / `KLINE_TIMEFRAMES` / `isKLineTimeframe` |
| `plot-contracts` `IndicatorBarsRequest` | 改为 `PeriodIndicatorBarsRequest \| AutoIndicatorBarsRequest` 判别联合 |
| `plot-contracts` | 新增常量 `DEFAULT_AUTO_DETAIL_BARS`；删除单页上限常量 |
| `plot-contracts` `IndicatorMarketContext` | 新增可选 `tickSize` |
| `plot-contracts` / `core` `IndicatorDefinition` | 新增可选 `panelSection: 'scripts'`（共享类型 `IndicatorPanelSection`） |
| 脚本 API | 新增 `syminfo.mintick`、`input.detailTimeframe`；`securityLowerTf` 选项新增 `calcLookbackMinutes`、`maxBars` |
| `volume-profile` 库 `ProfileConfig` | 新增 `pocLabel`、`developingPoc/Vah/Val`、`rowTicks`、`tickSize`、`barMs`、`maxBoxes`；宽度按主图根数封顶 |
| 设计 Token | 新增 `volumeProfile.valueAreaBand` |

## 非目标

不与 TradingView 做像素级对齐：发展期价值区带用单色低透明度填充，POC 实时线样式也保持本项目既有风格。
