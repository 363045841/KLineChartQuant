# 视图工作区

本文规定 `kline` 与 `timeshare` 两个视图工作区的状态隔离、切换、运行时安全与布局持久化；布局文档字段与归档生命周期见 [布局文档](layout-document.md)，投影顺序见 [运行时投影协调者](../architecture/runtime-projection-coordinator.md)。

## 决策

用户指标、Pane 布局与轴配置按工作区隔离：`kline` 与 `timeshare` 各自保存独立实例、Pane 规格、比例与完整轴配置。`ChartDataViewId.TimeShare` 与 `ChartDataViewId.FiveDayTimeShare` 归并到同一个 `ChartWorkspaceId.TimeShare` 工作区；`KLine` 映射到 `ChartWorkspaceId.KLine`。

## 状态模型

- `IndicatorState` 的 `workspaces` 为两个工作区分别保存完整 `IndicatorInstanceConfig[]` 快照；`instances` 是当前活动工作区的只读派生视图，`configurations` 暴露两个工作区的只读配置。`restoreWorkspaces` 恢复两个工作区的用户实例（过滤掉警报定义，只保留指标实例及 `hidden`/`timeframeVisibility`/`params` 等完整字段）；`setActiveWorkspace` 切换活动工作区并在 `batch` 中递增 `configRevision`。
- `PaneState` 的每个工作区保存 `paneSpecs` 完整规格（`id`、`ratio`、可选 `visible`/`minHeightPx`/`capabilities`）；`paneRatios` 是当前工作区的只读派生视图，不是第二份持久化状态。切换活动工作区时 `PaneState.actions.setActiveWorkspace(workspaceId, retainedPaneIds)` 可把仍被全局系统对象占用的容器补入目标工作区（`ChartStateKernel.actions.setDataView` 传入当前系统价格 Pane ID），其余用户 Pane 不跨工作区复制或同步。
- `AxisState` 为每个工作区保存按 `axisId` 索引的完整 `AxisConfigMap`；`configs` 是当前活动工作区的只读派生视图。轴配置只在轴创建时由 `createAxisConfig` 写入默认值，读取方不补字段。
- `IndicatorState`、`PaneState`、`AxisState` 独立于指标定义注册表和渲染运行时；状态可以保存尚未注册/加载指标的实例与 Pane。当前工作区只向 renderer、layout 与 Vue 框架绑定暴露只读视图；非活动工作区不创建运行时 Pane renderer 或指标 Layer。

## 切换

`ChartStateKernel.actions.setDataView(view, lastBarPeriod?)` 在一个 `batch()` 中：

1. 写 `mode.dataView`（分时视图收到主图周期时同时保存 `lastBarPeriod`）；
2. 激活 `indicator` 的对应工作区快照；
3. 激活 `pane` 的对应工作区快照并保留全局系统对象的 Pane 容器；
4. 递增指标配置 `configRevision`。

切换不复制、删除或同步另一个工作区的用户指标、参数、Pane 与轴配置；`mode` 管理的主序列画法、行情数据、视口与 renderer 实例均不属于某个工作区的用户配置。首次创建时两个工作区都从单 `main` Pane 的初始规格开始；之后只由布局恢复或用户命令改变各工作区内容。

## 运行时安全

- 指标计算计划只由当前活动工作区的实例生成；数据视图切换使运行时投影协调者重新捕获快照，释放旧工作区指标 Layer 与 Pane 投影，并激活当前工作区的指标实例、Pane 与完整轴配置。旧视图发起的异步计算即使返回，也只有匹配当前计划的请求身份会被投影；结果仓库仍按 feed 与请求键隔离，不跨工作区拼装渲染状态。
- `configRevision` 在影响计算身份的实例变化、工作区恢复与切换时递增；收藏、显隐等展示配置不改变计算 revision。渲染投影以当前 `planned` 实例映射为准，非活动工作区的 renderer 与 render state 在切换时卸载，不在后台渲染。
- 异步指标定义加载由注册表提交信号驱动：定义发布在同一个批次里发布 `revision` 与 `commits` 快照；实例先按配置恢复，定义就绪后经同一投影链路补齐计算与 Layer，不改变 Pane 布局。

## 持久化

K 线与分时工作区不单独建立存储，随布局文档的 `LayoutDocument.workspaces` 保存：每个工作区包含完整用户指标实例、`paneSpecs`（含高度权重，无独立 `paneRatios` 字段）与完整轴配置；`mode` 管理的主序列偏好、行情数据、视口与 renderer 实例不作为工作区配置保存（视口按独立 `LayoutDocument.viewport` 保存）。`LayoutManager` 把具名文档写入 IndexedDB 的布局归档；`createChartController` 在 Chart 挂载后调用 `LayoutManager.initialize()` 恢复活动布局，随后订阅 `chart.layoutInputs` 将工作区变化交给自动保存（600ms 防抖）；切换、`pagehide` 与销毁前补写。

## Runtime 启动阶段

Chart 构造阶段只建立 Kernel、Scene、layout 与各领域命令面等运行时依赖，然后由 `Chart.startRuntime()` 统一启动：

1. `RuntimeProjectionCoordinator.start()` 建立唯一 effect 并立即执行首次完整投影（轴同步、Pane/轴/图层投影与首帧绘制请求）；
2. 安装 `observeViewport` 容器尺寸观察，首次测量同步提交；
3. 如果已有初始 viewport，立即布局 Pane；
4. 安装活跃 renderer 可见性投影，最后安排首帧绘制。

没有独立的 `ChartIndicatorManager.start()`；指标投影统一由协调者的 effect 从完整 kernel 快照读取并订阅后续变化。布局恢复发生在控制器创建之后，通过状态提交驱动同一投影链路，因此恢复快照与运行时用户操作经过同一 reconcile 过程。
