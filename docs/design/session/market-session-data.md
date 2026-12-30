# 内置市场交易时段数据

本文规定市场会话配置的数据来源、字段语义与交易日规则，不规定具体数据源连接器的实现。

## 唯一数据源

`packages/core/src/foundation/config/marketSession/builtinMarketSessions.json` 是内置配置的唯一来源，`BUILTIN_MARKET_SESSIONS` 直接读取该 JSON，原有具名常量（如 `ASHARE_MARKET_SESSION`、`HK_MARKET_SESSION`、`KR_MARKET_SESSION`、`US_MARKET_SESSION`、`FOREX_MARKET_SESSION`）只是同一份数据的引用。当前内置键包括：

- 股票与加密现货/永续：`CN`、`HK`、`KR`、`US`、`BINANCE_SPOT`、`BINANCE_PERP`。
- MT5：`MT5`（近似工作日全天画像）、`MT5-FX`（纽约 17:00 日界）、`MT5-CRYPTO`（UTC 24/7）。
- 国内期货：`SHFE`、`INE`、`DCE`、`CZCE`、`GFEX`、`CFFEX`。

时钟以 IANA 时区下的当地分钟表示；默认 `sessions` 只包含常规盘，保留分时图既有网格语义。`slotMinutes` 决定分时槽位粒度，`tradingDays`、`calendars`、`notes`、`sources` 描述星期、年度例外与可核对的边界。

## 交易日 `dayBoundary`

交易日起点由 `dayBoundary: { time, zone }` 声明，按该时区墙钟的 `HH:mm` 换日；省略表示自然日 00:00。它不进入 `sessions`：夜盘属于下一交易日，不能改写常规盘的槽位语义。

- 国内商品期货使用 `time: "20:00"`（`Asia/Shanghai`），位于日盘收盘之后、夜盘开盘之前；`CFFEX` 无夜盘，使用自然日 `00:00`。
- `US` 使用 `{ time: "21:00", zone: "America/New_York" }`：周日 21:00 开周、周五 20:00 收周，夜盘 21:00–次日 04:00 归下一交易日，IANA 时区自动应用夏令时。
- `MT5-FX` 使用纽约 17:00 日界并声明 `defaultAggregation: "ny-close"`；`BINANCE_SPOT` / `BINANCE_PERP` 与 `MT5-CRYPTO` 使用 UTC 自然日。

规则详见 [交易日分隔线](trading-day-separator.md)。

## 扩展时段与年度例外

- 扩展时段与常规盘分开。`extendedSessions` 按交易场所（如 `NASDAQ`、`NYSE_ARCA`、`NYSE_AMERICAN`）声明 `premarket` / `postmarket` / `overnight`，`sessions` 仍只保留常规盘 09:30–16:00。`NASDAQ` 与 `NYSE_ARCA` 为盘前 04:00–09:30、盘后 16:00–20:00、夜盘 21:00–次日 04:00；`NYSE_AMERICAN` 为盘前 07:00–09:30、盘后 16:00–20:00 且不声明夜盘；20:00–21:00 为暂停。脚本时间上下文按 `exchange` 选取场所配置，合并为 `premarket` / `postmarket` / `overnight`。
- `KR` 的盘前 08:30–08:40 与盘后 15:40–16:00 与连续竞价机制不同，交易方式记录在 `notes`，不写成股票常规连续交易；不把未核实的特殊开收盘日硬写入 `specialSessions`。
- 板块、产品、交易场所不同的时段须用宿主 `marketSessions` 配置覆盖，不以地区代码推断所有证券；`MarketSessionRegistry` 构造或 `register` 接受覆盖并校验时区与时段。
- `calendars` 记录明确年份的官方休市与特殊常规盘时段，日期为交易所本地日期；没有覆盖的年份表示未知。临时停牌、恶劣天气与维护不由固定年度表预测。
- `MT5` 仅保留近似展示画像并标记 `approximate: true`；实际时段要按经纪商和品种读取 `SymbolInfoSessionTrade`，不能把所有 MT5 品种解释成外汇 24/5。

## 时间规则消费

- 交易日唯一规则在 `packages/plot-contracts/src/sessionTime.ts` 的 `tradingDayIndex()`：有效时区优先显式 `timezone`，否则取 `dayBoundary.zone`，再否则取市场 `timeZone`；`localDayIndex + (boundaryMinutes > 0 && minuteOfDay >= boundaryMinutes ? 1 : 0)`。Core `foundation/time/impl/tradingDay.ts` 与交易日分隔线直接复用该函数，不再从活动时段或自然日反推交易日。
- 脚本 `time` / `time_close` / `session` / `timeframe.change` 与低周期分桶统一消费 `plot-contracts/src/timeApi.ts` 的时间规则。时段挂接规则：交易日 T 覆盖 `[T-1 的 dayBoundary, T 的 dayBoundary)`；开时刻不早于 `dayBoundary` 的时段属于前一自然日，其余属于交易日当日。休市日与 `tradingDays` 对所有时段生效，常规早收 `specialSessions` 只覆盖 `regular`，不覆盖扩展时段。
- 图表持有同一份 `MarketSessionRegistry` 并传入 `MarketRuntime` 与脚本时间上下文；分时几何仍只读取常规 `sessions`。
- D 周期开收盘取该交易日全部已声明时段（常规盘、盘前、盘后、夜盘）的首尾；没有任何时段时退到该交易日的 `dayBoundary` 区间。周线与月线按交易日索引对齐，并以 `dayBoundary` 为周/月切换边界，不再用活动常规时段推算周期。
- 扩展时段必须明确选定交易场所后配置到 `premarket` / `postmarket` / `overnight`；年度配置不取代行情源的权威历史交易日历。
