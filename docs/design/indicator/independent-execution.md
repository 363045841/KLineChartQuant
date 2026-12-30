# 指标执行与资源生命周期

本文规定指标计算任务的调度、结果发布、取消边界与 Worker 资源生命周期；不覆盖结果投影与实例渲染状态（见 `indicator-instance-status.md`、`indicator-instance-render-binding.md`）。

## 职责分工

- 会话级行情读取 `readIndicatorBars`（`engine/calculation/market/impl/readIndicatorBars.ts`）按需调用 `MarketDataService.read / readSymbol` 补历史并投影脚本 Bar，不持有缓存或实时订阅；计算身份的任务由 `CalculationHub` 持有。
- `CalculationHub`（`engine/calculation/impl/createCalculationHub.ts`）按行情 feed 身份与计算身份管理运行任务与待执行输入；消费者通过 `createClient` 注册计划（`setPlan`），`onCommit` 接收当前计划完整结果，`onResult` 逐次接收每个提交结果；`updateFeed` 发布行情快照，`submit` 走同一执行器与结果仓库做预览计算，`destroy` 释放全部 lane/计算器/结果。
- Worker 执行端口由宿主注入：`createScriptWorkerPool` 按给定线程数维护固定上限、FIFO 队列与每线程编译缓存；它不了解行情版本、指标轻重或实例关系。`prepareScriptMarketData` 在池外异步准备请求与期权快照，网络等待不占用线程。编译线程与执行线程实现由宿主注入（浏览器 Web Worker / Node `worker_threads`）。
- `CalculationHub` 同时是已发布结果的唯一仓库：按数据身份与计算身份保存 `CalculationResult`，并保留每份结果自己的 `timestamps` 与 `dataRevision`。图表消费者的 `onCommit` 取当前计划完整结果；订阅 `onResult` 的消费者（如警报）逐次消费；预览计算（Agent/无头读取）与图表、警报共用仓库，但不进入任何消费者的提交快照。

## 实时输入与结果替换

- 每个计算身份（全局结果键）最多存在一项运行任务和一项最新待执行输入；相同数据版本/行情依赖复用现有任务或已完成结果，新版本只替换待执行输入，不因普通 tick 取消正在运行的任务，也不会产生并发计算风暴。
- 运行完成后先提交该身份的结果，再执行最新待执行输入；仍有新输入时按顺序继续，界面可继续展示上一份已提交结果，允许同一执行域中较早完成的快照先上屏，避免高速行情下永远无法发布。
- 结果按完成顺序与数据版本单调前进：旧任务不得覆盖新会话、已删除身份或较新的结果；每份结果携带自己的时间轴，不把旧数组套到新 K 线下标。计算函数与结果规范化只负责单任务的数值与错误，不拥有数据版本缓存、取消控制器或整批等待屏障；调用者等待 `compute` 返回只用于操作结束通知，不阻塞其他指标上屏。

## 取消边界

- 普通行情 tick 与目标周期实时帧更新不取消运行任务。
- 删除实例、修改计算参数/输入、替换源码定义、切换行情执行域与图表销毁只撤销对应身份的生命周期。`pruneOwned` 在消费者计划变化时取消不再被任何计划/预览引用的 lane 并释放计算器；定义替换时同一内部键的计算器 identity 变化会释放旧会话并按新身份重建。
- 取消排队的 Worker 任务直接从队列移除；显式取消正在同步执行的脚本时终止其独占线程，后续按需重建。普通脚本错误作为带 `error` 的结果提交，不销毁线程；线程协议/故障会重建槽位。取消后的异步 prepare 结果不能写入新线程槽位。

## 行情需求

- 行情需求身份由来源、品种、周期、复权、聚合方式、请求模式与预算组成，独立于每次实时计算的版本；多个计算使用者共享同一需求，最后一个退出、会话切换或图表销毁时才中止分页；脚本等待被取消只撤销等待者，不拥有历史任务的取消权。
- 当前品种在分页前建立实时订阅；历史加载期间收到的新事实优先于较早的历史快照。历史范围未扩大且实时尾部已覆盖时重算只读取公共 Buffer；需求范围扩大时补历史；当前准备尚未完成时优先复用而不取消重启。

## 失败与状态

- 计算异常/脚本错误转为可传输的 `CalculationFailure` 并随结果提交，不切换执行链路、不重复重试另一份实现；`ChartIndicatorManager.handleCalculationError` 记录计算层错误。
- 实例状态不属于执行层：计算中枢只提交结果，由 `ChartIndicatorManager` 按当前计算身份是否已有已提交结果推导 `loading | ready | error`；完整定义与场景表见 [指标实例状态](./indicator-instance-status.md)。
