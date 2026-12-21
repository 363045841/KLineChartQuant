# 内置市场交易时段数据

`packages/core/src/foundation/config/marketSession/builtinMarketSessions.json` 是内置配置的唯一来源，覆盖当前注册的 CN、HK、KR、US、MT5、BINANCE_SPOT/BINANCE_PERP，以及国内期货交易所 SHFE、INE、DCE、CZCE、GFEX、CFFEX。原有具名常量与注册表读取同一份数据。时钟以 IANA 时区下的当地分钟表示；默认 `sessions` 只包含常规盘，保留分时图既有网格语义。

交易日起点由 `dayBoundary: { time, zone }` 声明，按该时区墙钟的 `HH:mm` 换日；省略表示自然日 00:00。它不进入 `sessions`：夜盘属于下一交易日，不能改写常规盘的槽位语义。国内商品期货使用 `time: "20:00"`；美股 23/5 自 2026-12-06 起使用 `time: "21:00", zone: "America/New_York"`，周日 21:00 开周、周五 20:00 收周，夜盘 21:00–次日 04:00 归下一交易日。用途与规则见[交易日分隔线](session/trading-day-separator.md)。

扩展时段与常规盘分开。US 按具体交易所列出盘前（04:00–09:30）、盘后（16:00–20:00）与夜盘（21:00–次日 04:00，NASDAQ 与 NYSE Arca），20:00–21:00 为暂停；`sessions` 仍只保留常规盘 09:30–16:00。不把 NYSE 订单接收时段当成可成交盘前；港股集合竞价随机结束，不能硬写成连续交易。KR 的盘前盘后交易方式与连续竞价不同，记录在 notes。板块、产品、交易场所不同的时段须用宿主 `marketSessions` 配置覆盖，不以地区代码推断所有证券。

`calendars` 记录明确年份的官方休市与特殊常规盘时段，日期为交易所本地日期。没有覆盖的年份表示未知。临时停牌、恶劣天气与维护不由固定年度表预测。MT5 仅保留原来的近似展示画像，标记 approximate；实际时段要按经纪商和品种读取 SymbolInfoSessionTrade，不能把所有 MT5 品种解释成外汇24/5。

现有分时几何仍读取常规 sessions。脚本 time/time_close/session/timeframe.change 与低周期分桶统一消费 plot-contracts 的时间规则；Chart持有的同一份注册表传到MarketRuntime，再随快照提供给脚本。

时间规则的单一事实来源是 `plot-contracts/src/sessionTime.ts` 的 `tradingDayIndex()`：交易日起点只由 `dayBoundary` 决定，Core 交易日分隔线与脚本时间 API 共用同一实现，不再从当前活动时段或自然日反推。各时段按交易日归属挂接：开时刻不早于 `dayBoundary` 的时段属于前一自然日，其余属于交易日当日；休市日与 `tradingDays` 同时约束常规盘和扩展时段，`specialSessions` 早收只覆盖常规盘，不覆盖扩展时段。

D 周期的开收盘取该交易日全部已声明时段（常规盘、盘前、盘后、夜盘）的首尾；没有时段时退到该交易日的 `dayBoundary` 区间。周线与月线按交易日索引对齐，并以 `dayBoundary` 为周/月切换边界，不再用活动常规时段推算周期。扩展时段必须明确选定交易场所后配置到 premarket/postmarket/overnight；年度配置不取代行情源的权威历史交易日历。
