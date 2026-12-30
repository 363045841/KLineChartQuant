# Binance 现货市场时段

Binance 连接器的品种描述返回 `sessionId: BINANCE_SPOT`，市场时段注册表为该 ID 提供对应的内置配置。

- 配置定义在 `packages/core/src/foundation/config/marketSession/builtinMarketSessions.json` 的 `BINANCE_SPOT`：`timeZone` 为 `UTC`，`sessions` 为每日 `[0, 1440)` 分钟，`slotMinutes: 1`，`tradingDays` 为 `[0,1,2,3,4,5,6]`，`dayBoundary` 为 `{ time: "00:00", zone: "UTC" }`。
- 该配置独立于 `MT5` / `MT5-FX` 外汇时段，不把外汇的周末休市或纽约 17:00 日界用于现货；永续合约使用独立的 `BINANCE_PERP` 配置。
- 日线倒计时对非近似日线消费该配置，以交易所时区的当日首段开盘到末段收盘为边界，因此 Binance 日线按 UTC 午夜收线；其他周期按时间戳与周期长度计算。规则见 [最新价倒计时](last-price-countdown.md)。
