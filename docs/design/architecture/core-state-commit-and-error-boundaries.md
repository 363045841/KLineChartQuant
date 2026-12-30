# Core 状态提交与异常边界

本文规定 Core 中多信号状态如何一次提交，以及各操作边界如何保留、报告或终止失败；不重复响应式原语内部机制（见 [响应式派生状态](../state/reactivity-derived-state.md) 与 [状态通知的订阅者隔离](../state/subscriber-error-isolation.md)）。

## 一次提交与候选准备

- 状态所有者保留可写句柄，对外只暴露 `ReadonlySignal`、只读派生与快照；派生值按读取时的当前输入重算，不形成第二份状态。
- 涉及多个信号的操作在发布前准备并校验候选结果，再用一个 `batch()` 写入全部字段，让订阅者只看到完整提交。典型入口：`ChartStateKernel.applyLayout`、`PaneManager` 的实例与 Pane 联动命令、`ChartMarketCommands.commitState`、部件状态恢复、`PaneManager` 完整布局导入。任一校验在写入前抛错时不留下部分写入；事务式替换失败时恢复先前快照（如布局切换归档提交失败回滚图表恢复）。
- 场景 Layer 列表由 signal 管理；Layer 对象保留渲染接口允许的原地可变资源字段（如可见性、z），修改不制造第二份 Layer 列表。命令注册表对外只提供查询与订阅，命令表与快捷键表由注册表在单次提交中发布，快捷键视图不在消费侧另存状态。
- K 线分页同时扩展两端时数据缓冲发布一个 `extend` 变更并携带 `prependedCount`（旧首根之前新增的根数），时间导航据此补偿滚动；单向 `prepend`/`append` 走各自变更种类。分时序列在没有显式日期时复用当前活动分时序列的 `tradingDate`，不重建同交易日键。

## 操作边界与异常

- 持久化读写失败以 `PERSISTENCE_ERROR_CODES` 的 `KLineChartError` 传播（缺失与损坏、读失败、写失败、阻塞、释放、版本不匹配分开）；消费层不把损坏/读取失败当空数据，也不在读取路径补默认值。可恢复的界面偏好读取由 `loadPreference` 记录日志并回退缺省；显式保存和领域命令把失败拒绝给调用方。
- 命令分发在 `CommandRegistry` 内隔离解析与执行失败：键盘匹配抛错或异步 `run()` 拒绝经 `onError` 上报（缺省 `console.error`），不吞掉注册/调用期间的同步契约错误；仅对已匹配快捷键阻止默认行为并执行命令。
- 渲染后端准备是可降级的局部边界：`prepareRenderer` 按偏好顺序尝试（WebGPU → WebGL → Canvas，WebGL → Canvas，Canvas 自身），记录首个错误并把有效后端状态标为 `degraded`；`createDefaultRendererHostSync` 在 WebGL 创建失败时回退 Canvas；设备丢失尝试 WebGL，失败标为 `failed`。Scene 不捕获业务 Layer 的绘制异常；GPU 直出批次失败会记录错误并在同帧回落到 2D 合成。
- Vue 宿主边界：`KlineWorkbench` 的 `onErrorCaptured` 记录并向外 emit `error`；工作台品种解析失败在界面呈现可重试错误且不重建图表或 Agent 实例；`KLineChart` 初始化/指标定义加载失败记录日志并保持可诊断状态；主题上下文由宿主提供，缺失时显式抛错而不是隐式兜底。设置/输入控件自身的校验错误直接抛出领域错误，渲染层不吞错。
- 异步请求在切换或销毁时通过 `AbortSignal` / `AbortController` 取消；取消后的结果（品种目录应答、历史补齐、计算任务）不得提交或发布。计算中枢对被取消任务返回 `null`，角色/图表只保留当前选择对应的结果。

## 主序列切换进行中约定

- `ChartMarketCommands` 用单个 `AbortController` 管理最近一次切换：`setPrimaryMarket` / `applyLayout` 在候选校验与序列准备完成后提交选择并置 `switching = true`；首次历史就绪/失败、请求被后续切换取代或提交同步异常时，当前请求把 `switching` 置回 `false`。`ChartController.switching` 直接只读暴露该信号，Vue 宿主据此派生加载态，不维护 `pending` 镜像或切换序号。
- 数据补齐失败不拒绝切换 Promise：首屏历史、品种解析、视口恢复失败只写入 `selectionError`（失败原因与数据错误通过控制器错误信号呈现），已经提交的布局与选择保持。Promise 拒绝仅对应命令被拒绝的同步路径（例如非法会话或状态写入失败）。
- `applyLayout` 在同一个批次内先提交主品种身份（必要时清空旧手动范围），再恢复布局字段，再切换数据视图；布局恢复不等待指标定义下载与历史数据，异步补齐随后观察同一请求是否仍为当前。
