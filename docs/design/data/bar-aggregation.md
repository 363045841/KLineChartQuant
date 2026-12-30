# 数据聚合身份

`BarAggregation` 是 K 线请求、缓存、序列与实时流的必填身份，取值定义在 `packages/core/src/data/provider/types.ts`：

| 取值 | 语义 |
|---|---|
| `original` | 保留上游原生周期边界；网关仍需完成伪 UTC 到真 UTC 的校正，校正不是聚合方式 |
| `utc` | 先完成 UTC 校正，再按数据源定义的统一 UTC 边界重采样 |
| `ny-close` | 传统欧洲券商口径（EET 日界，UTC 周日短棒并入周一首根） |

UTC 校正始终是网关不变量，不能把 `original` 理解为未校正的原始时间。单一品种和对比视图都通过市场模型的默认口径取数，不以视图名称或比较状态另造聚合方式。

## 市场模型与默认口径

- `MarketModel`（`packages/core/src/data/provider/types.ts`）同时声明 `defaultAggregation`、`supportedAggregations`、`pageLimit`、交易日历等模型事实；市场模型由宿主静态声明或 Connector 探测返回，进入 `MarketSessionRegistry` 与能力观测。
- `MarketDataService.defaultAggregation(source, marketModelId?)` 按“当前探测到的 `marketModels` → 源注册的 `marketModels` → `original`”解析默认聚合口径。
- `ChartDataManager` 在加载/切换序列时用该默认口径构造 `BarsSelection`，并通过 `MarketDataService.bars(spec, { aggregation, ... })` 取数；没有第二处 UI 聚合开关。
- `SourceCapabilities.aggregations` 声明源实际支持的聚合方式；缺省只表示支持 `original`。`sourceServes()` 在请求指定 `aggregation` 且源已声明集合时校验，不支持返回 `no`。

## 数据身份与消费点

`barAggregation` 必须同时进入：

1. Provider 请求、协议请求载荷与响应；
2. `MarketDataCache` 键与 `BarsSelection`（含 `seriesSelectionKey`）；
3. `MarketDataService` 的序列句柄、缓存查询与实时订阅参数；
4. `data/stream` 的连接键（`source|period|aggregation|adjustment`）与派发后的服务重同步。

切换品种/视图或改变聚合方式时，旧序列按引用计数释放，新选择建立独立序列；旧异步响应因序列身份不匹配不能写回当前视图。

## 失败语义

源或连接器不支持请求的聚合方式时必须显式拒绝（路由能力拒绝或明确错误），不得返回 `original` 数据并伪装为请求口径，否则缓存、指标和实时流会把不同桶边界当成同一序列。
