# 行情计算与脚本警报

本文规定共享行情运行时、计算中枢、脚本定义与警报服务的所有权和契约；不规定具体指标公式、脚本语言实现和图表渲染。行情序列仓库与取数见 [行情数据服务](../data/market-data-service.md)，警报持久化见 [浏览器持久化与迁移](../persistence/persistence.md)。

## 所有权与边界

- `createMarketRuntime({ market, definitions, clock })` 创建共享运行时，持有串联的 `MarketRuntime.market`、`definitions`、`data`（`MarketDataService`）、`calculation`（`CalculationHub`）、`marketSessions` 与 `clock`，并提供 `dispose()`。Worker 池由脚本执行服务持有，不属于运行时。
- 图表通过 `createChartController({ runtime })` 接入，警报通过 `createAlertRuntime({ runtime, store, onError })` 接入；两者都从 `runtime.data` 取数，警报在没有图表时仍可运行。图表与警报是平级消费者，各自持有计算 client 与行情订阅租约；任意一方销毁都不释放中枢、定义注册表或行情宿主。
- 定义注册表按运行时创建，不存在全局注册表；定义替换时注册表写入新的元数据对象，计算层以该对象作为 `CalculationDefinition.identity` 判断实现是否变化：身份相同复用计算器，身份变化销毁旧计算器并丢弃对应结果。
- 警报规则按数据源、品种、周期和复权寻址，服务生命周期随宿主运行时；布局 ID 只标识图表布局，不参与警报寻址。

## 行情修订与计算中枢

- `MarketDataService` 只发布两类 K 线修订：历史/增量加载发布序列修订（无实时帧），实时流帧额外携带 `realtime { barTime, time, closed }`。修订字段为序列选择、品种描述、修订号、`DataChange` 与可选实时帧信息。
- `createMarketRuntime` 是计算中枢的唯一发布入口：订阅 `data.subscribeBars`，把 K 线变化写入合并窗口（`CALCULATION_FLUSH_MS = 500`，按最近计算耗时自适应节奏 `max(500, cost * 6)` 封顶 `5000`，序列仍有任务时背压等待），再用 `calculation.updateFeed` 推给计算中枢；序列被释放时 `forget + removeFeed`。定义提交被替换/移除时调用 `calculation.invalidateDefinitions`。
- `CalculationHub` 不认识图表、Pane 或视口，只按 `feedKey`（序列选择键）与消费者本地 `request.key` 组合全局结果键去重、调度和提交。同一 feed 上相同定义、参数和求值请求的多个规则/实例共用计算；每个消费者通过 `createClient(id, handlers)` 注册完整 `FeedPlan`，计划变化整份替换。
- 两类消费方式：
  - `onCommit` 接收该消费者在一份行情上的最新完整结果集；结果必须都已产出且不超过当前行情修订，落后一版可先提交再追平。
  - `onResult(feed, result)` 逐个结果版本接收，用于要求逐次消费的警报；存在此类消费者的计算链保留中间版本，纯提交型消费者可合并等待最新版，只裁剪仍在形成的非收线帧，收线帧不丢弃。
- 预览读取通过 `hub.submit(feed, request, signal)` 加入同一计算队列；结果不进入任何消费者的提交，按 `PREVIEW_RESULT_LIMIT = 16` 个结果做 LRU 保留。计算失败以 `result.error` 返回，不抛出给其他消费者；调度器自身异常经 `onError` 上报。取消的任务返回 `null`，取消或过期结果不得提交。

## 脚本与规则

- 警报脚本用 `defineAlert({ version, name, frequency, title?, info?, onBar })` 声明，与指标共用执行链路但没有渲染位置、不进入指标面板。`frequency` 默认取 `once`、`per-bar`、`per-bar-close`、`all` 之一，规则可覆盖；编译器要求警报源码包含直接 `alert()` 调用，指标脚本调用 `alert()` 直接报错。
- `alert(message, { condition?, level? })` 只在当前实时帧对应的 K 线上产出事件；历史加载、前插与回放不产生警报事件。事件携带触发 bar 的 OHLCV；实时帧是当前未完成 bar，收盘帧是已收盘 bar。`barstate.prevPrice` 为同一根 K 线上一次实时更新价（首笔实时与历史计算为 `undefined`），`close[0]` 是当前 K 线最新价格；`session.includesEvent()` / `session.includesEvent(custom)` 用实时事件时间判断常规或自定义时段，内置价格脚本 `packages/script/scripts/price-alert.ts` 按“始终 / 仅在交易时段内 / 自定义时段”参数调用它。
- 每条规则使用独立 ID，通过 `definitionId` 引用已注册警报脚本；`inputs` 保存实例参数，计算时与脚本默认标量参数合并（只保留脚本声明的键与同类型覆盖值）。同品种上的同一脚本可以创建多条规则，它们按相同计算身份共享结果、各自记录与投递。
- 规则频率语义：`once` 首次接受事件后终止并把完成时间随规则同事务保存；`per-bar` 每根 K 线只接受第一条事件（按 `barTime` 去重）；`all` 接受每条事件；`per-bar-close` 通过 `closeOnly` 请求只在收盘帧判断，且只在该帧 `realtime.closed` 为真时记录。冷却 `cooldownMs` 与过期 `expiresAt` 由服务按 `clock.now()` 判断；`alertStatus` 从规则、脚本频率、最近触发与错误推导 `paused` / `triggered` / `expired` / `error` / `active`，不落盘状态字段。
- 规则新建、编辑或启用后把该规则的已评估修订设为当前行情修订，因此从下一次行情更新开始消费事件；停用规则仍保留对脚本的引用。删除警报脚本或包含它们的库文件夹前由宿主注入的 `isDefinitionReferenced` 检查规则引用，被引用时拒绝删除；删除库或文件夹另有各自的库引用检查。
- 规则与触发记录分别持久化在 `alertDatabase` 的 `rules` 与 `triggers` store（`rules` 按规则 id 一行、`triggers` 自增）；触发追加与 `once` 规则终态、全局日志窗口裁剪在同一读写事务内完成，事务提交后才更新 `triggers` 信号并按规则渠道发送通知；规则写入与触发清空走串行写入队列，持久化或投递失败统一交给 `onError`，不回退第二份内存存储。

## 投递模板

规则保存一条消息模板，触发时由 `packages/core/src/features/alerts/template.ts` 渲染；`in-app`、`sound` 与 `subscribeNotifications` 的其他渠道共用同一段文本。

- 占位符清单：`{{ticker}}` `{{exchange}}` `{{interval}}` `{{name}}` `{{open}}` `{{high}}` `{{low}}` `{{close}}` `{{volume}}` `{{time}}` `{{timenow}}` `{{condition}}` `{{level}}` `{{message}}`。
- 取值只来自规则快照、触发事件与时钟：价格/成交量复用 `foundation/format/quoteText.ts` 的格式化；`time` 是 bar 时间、`timenow` 是触发墙钟时间，均为本地 `YYYY-MM-DD HH:mm:ss`；脚本未提供 `condition` / `level` 时对应占位符保持原样，未知占位符原样保留。
- 服务在触发时渲染一次并保存到触发记录；之后修改规则模板不影响历史记录。
- Web 工作台的 `AlertNotificationStack` 订阅 `in-app` 与 `sound`；声音仅在规则显式选择 `sound` 渠道时投递，音频上下文在首次用户手势后启用，不阻断 `in-app` 卡片。

## 图表警报线

- 规则创建时保存 `editorKind`：右键创建的价格警报为 `price-alert`（只允许 `definitionId === PRICE_ALERT_ID`），脚本创建为 `script`。图表与侧栏按该字段打开对应编辑器，`definitionId` 继续标识计算脚本。
- 内置 `PriceAlert` 脚本通过 `plot.Line` 输出目标价/通道上下沿并用 `alert.line(plot, binding)` 声明规则输入绑定与价格换算关系；条件判断、参考线与事件文案共用同一目标价或区间。通道输出两条线，共用同一个 `ruleId`。绑定随运行结果进入 `ScriptSessionOutput.alertReferences` 与 `CalculationResult.alertReferences` 同级字段，绘图点与绘图选项不携带警报字段。
- 警报服务只从已提交的计算结果投影 `active` 状态的规则参考线；`paused`、`triggered`、`expired`、`error` 规则仍保留在列表但不出线。图表按当前主品种的数据源、品种 ID 与复权筛选参考线（周期可不同），用主图价格轴投影价格并裁掉轴外线段；关闭按钮提交规则 ID，由 `service.setEnabled(id, false)` 停用规则并收起该规则全部参考线。
- 参考线可拖动参数时，拖拽期间只由图表预览新价位与文本；松手且计算任务仍为当前时提交一次规则 `inputs` 修改；新结果出来前用 `pendingLineKey` 保留当前计算任务身份对应的预览线，任务被替换或结果提交后交接；取消手势直接清理预览。
