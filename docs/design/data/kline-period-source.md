# K 线周期清单的唯一事实来源

## 契约

周期值的唯一字面量表是 `packages/plot-contracts/src/market.ts` 的 `Timeframe`，它同时是脚本
API 暴露给作者的周期枚举。写法与 TradingView / Pine 一致：

`1` / `5` / `15` / `30` / `60` / `240` / `D` / `W` / `M` / `3M` / `12M`

- 宿主 `KLinePeriod` 是同一张表的键别名（`KLinePeriod.Daily = Timeframe.day`），不写第二套字面量。
- `KLINE_PERIODS` 的顺序即由小到大的比较顺序，与 `Timeframe` 的成员顺序一致。
- `isKLinePeriod()` 是字符串收窄的唯一入口，内部复用模块私有的校验集合。
- 新增周期先改 `Timeframe`，宿主的键映射与消费方随之生效。

## 派生关系

| 消费方 | 用法 |
| --- | --- |
| Provider 能力、缓存身份、会话恢复 | `KLinePeriod` 类型 |
| ChartDataManager 与 MarketDataCache 入参校验 | `isKLinePeriod()`，不再各自维护 Set |
| Agent 设置周期工具参数 | `Type.Enum(KLINE_PERIODS)` |
| request.security 的高低周期比较 | `KLINE_PERIODS.indexOf()` |
| 脚本 `Timeframe`、`request.security` | 同一张表，不再需要宿主值到脚本值的别名 |

## 旧周期值的迁移

旧版本使用 `1min` / `daily` / `weekly` 这类描述性值。迁移只允许出现在
`packages/core/src/data/provider/legacyPeriods.ts` 的冻结映射里：

- 浏览器：警报库版本 3、桌面标签库版本 2 在升级事务内改写记录。
- 布局文档：读取边界同时迁移 `currentSymbol`、指标/绘图的周期可见性、视口键里的周期。
- Node 宿主：SQLite 用 `user_version` 做一次性迁移。

运行时不再接受旧值；旧值只作为迁移输入存在。

## 脚本侧对应物

Script 包的 `Timeframe` 枚举由 `generate-script-enums.mjs` 从 plot-contracts 生成为 VM 全局枚举，
成员上的 `@summary` 也一并生成，编辑器补全因此能给出中文名。枚举值与宿主周期值完全相同，
`request.security` 只做 `isKLinePeriod()` 校验，不再有别名解析表。
