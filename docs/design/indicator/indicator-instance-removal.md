# 指标实例删除

本文规定指标实例删除、替换与空副图回收的唯一编排路径；不覆盖指标计算取消（见 `independent-execution.md`）。

## 单一编排入口

指标实例的所有删除与迁移路径统一收口到 `PaneManager`（`engine/pane/impl/paneManager.ts`）的实例命令面 `instances: IndicatorInstanceCommands` 与 Pane 命令面：

- `instances.remove(instanceId)`：找到实例后走批量回收 `removeInstances([instance])`。
- `instances.removeByDefinition(definitionId)`：筛出匹配 `indicatorId` 的实例批量回收（定义注销与宿主清理共用）。
- `instances.clear()`：回收当前工作区全部实例（含主图与副图）；副图随之回收，保留主图与系统 Pane。
- `actions.removePane(paneId)`：删除 Pane 并 `detachInstance` 其中全部实例；主图或仍承载内容的 Pane 不可删除。
- `actions.clearPanes()`：对无其它 Pane 内容（绘图/系统对象）的实例走同一回收规则。
- `actions.importLayout(specs)`：补入不存在的 Pane、回收被移除 Pane 中的实例并原子提交布局。

## 回收规则

`removeInstances(instances)` 是统一批量实现：

1. 计算删除后的剩余实例与仍被占用的 Pane；`nextSpecs` 保留满足任一条件的现有 Pane：仅剩一个 Pane（主图）、不属于这次删除触碰的 Pane、仍有剩余实例占用、或 `hasPaneContent(spec.id)`（包含绘图或系统对象）。
2. 归一化可见 Pane 比例；在单个 `batch()` 中逐个 `detachInstance(instanceId)`（只调用 `indicator.actions.removeInstance(instanceId)`），再 `pane.actions.commitLayout(nextSpecs)`；订阅者不观察到中间状态。
3. `detachInstance` 不单独维护实例轴偏好：轴身份由 `axis:<paneId>:<groupKey>` 从投影声明派生，删除后不再声明的轴由下一轮 `AxisStateModule.synchronize` 回收。

单实例删除只影响当前工作区，另一工作区的实例与布局不变。

## 实例迁移与轴

- `instances.move(instanceId, { kind: 'pane', paneId, index? })`：同 Pane 只重排 `ordinal`；跨 Pane 时保留实例身份与参数，按目标 Pane 位置重排目标 `ordinal`，源副图失去最后一个实例且无其它内容时回收；目标 Pane 的实例归属/排序与布局在同一 batch 提交。
- 轴按 `paneId + 定义量纲组` 自动派生；迁移实例不复制或单独清理“实例轴偏好”，源/目标 Pane 的轴声明随实例集合在下一轮投影同步（`axisState.synchronize` 补齐新轴、移除无声明轴）。

## 调用方与副作用

- Controller 与图例使用 `ChartIndicatorFacade`（`remove` / `removeByDefinition` / `clear` / `move`）；facade 在删除、按定义删除、清空、跨 Pane 移动成功后统一 `invalidateDrawingHistory()`，避免绘图历史引用已失效的 Pane；`PaneManager` 本身不写 UI/历史状态。
- Agent 指标命令通过同一个 `ChartIndicatorFacade` 调用，不再直接访问 `PaneManager.actions`，因此删除/移动自动带走宿主副作用。
- 定义注销：`ChartIndicatorManager` 订阅定义注册表 `commits`，在 `removed` 提交中通过注入的 `removeInstancesByDefinition(canonicalId)` 清理实例（Chart 侧该回调绑定 `ChartIndicatorFacade.removeByDefinition`），不直接调用 `indicator.actions.removeInstance`；同时丢弃被更新/移除定义的已提交结果，使相关实例回到首次等待。
- 删除实例只走 `PaneManager` 编排；状态层 `indicatorState.actions.removeInstance` 是受控内部动作，不直接暴露给 UI/Agent。各工作区相互隔离。

## 边界与不变量

- 实例删除只影响当前工作区；空副图只有在被删实例触碰、无剩余实例且无其它 Pane 内容时回收。
- 删除与 Pane 布局/轴投影在同一事务完成；任何删除路径不得留下无引用 Pane 或陈旧轴配置。
- 定义注销不绕过布局与轴清理；删除路径与其它实例删除共用同一回收规则。
