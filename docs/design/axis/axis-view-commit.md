# 轴视图统一提交

轴身份属于 Pane 内的量纲组：`axisGroupId(paneId, groupKey)` 生成 `axis:<pane>:<group>`。价格序列与主图指标共用 `price` 组；同一指标定义在同一 Pane 共用 `indicator:<definitionId>`；无数据对象的 Pane 内绘图共用 `drawing`。对象跨 Pane 迁移时源组失去最后一个对象即释放轴，目标组创建或复用轴；不存在对象稳定轴或全局价格轴。

## 状态与投影

StateKernel 的 `AxisStateModule` 是逐工作区完整轴配置的唯一来源。`RuntimeProjectionCoordinator` 用单一 `effect` 捕获完整快照并收敛提交期间再入的更新，提交顺序固定为：

1. `projectPanes`：把 Pane 规格投影到布局。
2. `projectAxes`：把轴声明/对象绑定投影到 Pane 与指标管理。
3. `configureAxes`：把完整轴配置（刻度、百分比基准）应用到运行时轴。
4. `projectLayers`：按轴绑定变化重建图层闭包；随后 `invalidateFrame` 并请求重绘。

各阶段在同一次 `batch` 中执行；若过程内发生再入，协调者重新捕获快照并完整重跑，直到收敛。投影失败时重置已发布快照且不发布视图，下一次同步重新完整投影。

`publishView` 经 `PaneProjection.publish()` 从当前可见 Pane 生成 `PaneGeometry`（id、top、height、轴带宽度、轴列几何）与 `ChartAxisLayout`（左右轴带宽度、时间轴高度、pane/corner 轴带），通过一次 `PaneState.setGeometry(geometry, axisLayout)` 原子写入状态；`ChartAxisLayout` 包含渲染器、时间轴画布与轴设置控件消费的同一份几何。帧内测量得到的新轴宽经 `ChartViewportCommands.commitAxisWidths` 提交后同样调用 `publishView` 发布。

## 消费

Vue 只通过信号桥读取已提交的 `paneGeometry`、`axisLayout`、`axisConfigs` 与按钮状态，不保存轴配置，也不在组件内独立推导轴几何。轴菜单目标由 getter 从当前列传递的 `axisId` 读取；控件只在 `axisLayout` 的已提交 band 内渲染，轴移除后对应 band 与控件一并消失，命令执行前再次核对 `controller`、目标 `axisId` 与配置，延迟到达的点击不提交命令。严格轴 API（`axes.get`、`axes.bindingFor`、`axes.configuration`、`Pane.axis`）对显式访问不存在轴抛出 `KLineChartError`，不替换为其他轴。
