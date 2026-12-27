# 行情管理实例

宿主创建 `MarketDataContext`，通过 `ChartMountOptions.marketDataContext`、Vue
`marketDataContext` prop 或 `MARKET_DATA_CONTEXT_KEY` 注入图表。多个图表共享同一个实例时，
连接配置和健康状态共享；不同实例的 Provider 与 transport 必须分别装配。
内置源可通过 `createBuiltinMarketDataContext()` 创建。

```mermaid
flowchart TD
  Host[宿主：创建、恢复、持久化、销毁] --> Context[Core MarketDataContext]
  Context --> Registry[权威快照：Provider / Connection / Policy]
  Context --> Health[实例级 Provider 健康检查]
  Registry --> Data[图表缓存、实时流、Agent]
  Registry --> Sources[唯一源目录视图]
  Health --> Sources
  Sources --> Vue[Vue 只读投影]
  Sources --> Agent[Agent 源列表]
  Vue --> Draft[地址编辑草稿]
  Draft -->|应用| Context
```

Connection 以明确的 `connectionId` 关联 Provider。BaoStock 与 TradingView 共用
`baostock-tradingview`，地址只保存一次。连接配置变化增加版本，旧拨测结果失效，
旧缓存请求取消，活动实时流重新订阅。Provider 的健康结果分别探测，不将一个上游
在线推断为其他上游在线。

健康探测只由宿主显式触发（打开选源器、管理弹窗或手动刷新）；注册、改址和配置
恢复只发布快照，不发起网络请求，也不会为了决定路由先去探测。

`enabled` 控制自动行情路由及显式查询的可用性；`searchEnabled` 独立控制品种搜索。
`priority` 决定自动路由和搜索的顺序。配置与目录来自注册表中的唯一快照，Vue 不另存
生效状态，不直接访问 localStorage。表单草稿只有提交后才成为生效配置。

宿主用 `configuration.peek()` 导出可持久化配置，监听 `configuration.subscribe()`
保存变更，用 `restore()` 恢复。凭据由宿主提供的 transport 管理，不进入配置导出。
宿主管理的连接声明 `endpointEditable: false`，管理界面和恢复偏好均不能覆盖地址。

组件卸载只释放自身订阅；共享健康请求按 Provider 和连接版本复用，分别计时和超时。
实例的 `dispose()` 只由宿主调用。未注入实例的旧宿主仍使用默认实例，但默认实例不
隐式加载或保存浏览器偏好。示例宿主的集成见 `packages/vue/preview/main.ts`。

## 取数与探测的边界

- **能力是声明，不是发现**：源级能力只由 Provider 注册声明（`DataSourceDescriptor.capabilities`）
  提供，用于路由与请求前筛选；品种级能力随 `InstrumentDescriptor` 返回；
  `provider/capability.ts` 是唯一解释层，其他模块不再直接解析 `capabilities` 字段。
- **声明可以是 `unknown`**：判定是三态 `yes / no / unknown`，路由决定用它（显式→试、
  auto→回退），UI 用它（显示“未声明”），不再用 `undefined` 或 `false` 混着表示。
- **显式源直达**：请求已经指明 source 时只有一个候选，不探测、不按源级能力过滤、
  不跨源回退；能力不足由这次请求返回的可纠正错误说明。
- **auto 不阻塞**：候选从已声明能力中按优先级选取；没有源声明能力时才退回未声明
  能力的源，全程同步，不等待任何探测。
- **探测只是观测**：`MarketDataHealth.refresh()` 由管理界面显式调用，按
  Provider + 连接版本单飞、带超时、失败记为 `offline` 事实；Connector 响应里的
  能力只写入 `MarketProviderHealth.observedCapabilities`，不写回声明，也不参与
  路由与实时订阅。
- **唯一源目录视图**：`MarketDataContext.sources` 一次性把注册表、健康观测与
  Provider 结构派生为 `MarketSourceView`；展示用能力按“观测优先、声明兜底”解析，
  Vue 设置页与 Agent 源列表都只读这一份结果，消费层不再自行拼接 fallback。
- **实时通道是结构事实**：`MarketDataProvider.streams` 的键就是支持的通道
  （`bars` / `quotes`），缺失即不支持；内置 HTTP 源在 `dataSourceRegistry` 用
  `streams` 声明一次，`createHttpSource` 按声明挂载传输。运行时订阅、UI“实时”
  徽标与 Agent 判定都读同一份结构，不依赖探测结果，也没有独立的实时能力布尔位。
- **单页上限取更严的一侧**：源级与品种级 `maxBarsPerRequest` 都生效；交易日历只认
  品种级 `tradingCalendar` 声明。
- **重试只覆盖取数**：只跳过确定性拒绝（不支持的能力、没有该品种），其余失败按
  策略重试。
