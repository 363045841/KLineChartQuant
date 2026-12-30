# 市场会话的消费边界

本文区分市场身份与交易时段，并规定 `MarketSessionRegistry` 的消费范围。

## 两个概念

- **market 身份**：`instrument.sessionId`（回退 `instrument.exchange`），进入 `symbolSpecIdentityKey`，所有品种必须非空且稳定；它不要求能解析为已注册交易时段。
- **trading session**：`MarketSessionConfig` 中的时区与开收盘区间，只有需要交易槽位的分时路径消费。

## 消费范围

会话解析只属于分时。非分时路径不要求 `market` 能解析为已注册会话：

- `Chart.configureModeForSpec` 只在 `isTimeSharePeriod` 时解析会话；分时的合法消费点包括 `Chart.setPrimaryMarket`（分时主品种）、`configureCurrentTimeShareSession`、`configureModeForSpec` 的分时分支与 `chartStateKernel.sessionSlots$`。
- `ComparisonCommands` 写入不做市场会话校验，对比品种 spec 来自搜索目录或 Agent 解析，写入口不引入通用合法性校验。
- 分时选择未知 market 时仍会显式抛错；Provider 侧使用自己声明的 `MarketSessionRegistry` 实例解析 `timeZone`（`getInstrumentTimeZone`），与 Chart 实例注册表无关。

## 约束

新增对比写入不得重新引入市场合法性硬校验；若未来确需校验市场，应以真正消费会话的功能为边界，而不是在通用写入口校验。数据源是否声明会话取决于它是否支持分时，而不是它是否需要 market 身份。
