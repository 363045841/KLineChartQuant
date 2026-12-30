# 指标实例状态与位置

本文规定指标实例配置、主轴/副图位置归属与 Pane 布局边界；不覆盖计算/运行时投影（见 [单向运行时投影](./indicator-instance-runtime.md)）或实例状态（见 [运行时状态](./indicator-instance-status.md)）。

## 状态模块

`engine/state/indicatorState.ts` 的 `createIndicatorState(definitions)` 在隔离闭包中持有：

```ts
{
  activeWorkspace: ChartWorkspaceId
  workspaces: Record<ChartWorkspaceId, readonly IndicatorInstanceConfig[]>
  configRevision: number
  favoriteIndicatorIds: readonly string[]
}
```

- `readonly.instances` 是当前活动工作区实例数组的 `computed`；`readonly.configurations` 是两个工作区的原始配置映射；`readonly.subPanes` 是由当前实例派生的 `SubPaneSpec` 投影（含 instanceId、paneId、indicatorId、ordinal、hidden、params）。
- 每个 `IndicatorInstanceConfig` 只保存 `instanceId`、`indicatorId`、`paneId`、`ordinal`、可选 `hidden`、可选 `timeframeVisibility`、`params`；不保存 `role`、`category` 或来源字段。实例角色由 `paneId === 'main'`（主图）或副图 Pane 派生，不单独持久化。`snapshotInstance` 冻结 params、把 `hidden` 归一为显式 true 或省略，并复制 timeframeVisibility。
- `IndicatorInstancePatch` 只允许修改 `indicatorId / ordinal / hidden / timeframeVisibility / params`；`instanceId` 永远不通过 patch 修改，所有写操作先按 `instanceId` 定位。

## Actions 与原子性

- `addInstance(entry)` 按调用方已分配的 `instanceId` 追加实例；`ordinal` 缺省取同 Pane 最大 ordinal + 1。实例身份由实例 API（`createIndicatorInstanceId`）分配，不按 paneId 推算。
- `updateInstance(instanceId, patch)` 重建单个不可变实例；`moveInstance(instanceId, paneId, ordinal)` 原子修改归属与序号；`applyInstanceOrder` / `applyPaneInstanceOrder` 按调用方给定完整顺序写回序号（不匹配集合时拒绝，顺序未变不写）。
- `removeInstance(instanceId)` 删除单个实例；`write()` 在一个 `batch()` 中写入当前工作区新实例数组，并在 `calculationInstancesEqual` 判定为 false 时推进 `configRevision`（仅比较长度、instanceId、indicatorId、paneId 与运行时影响计算的 params 键；hidden/timeframeVisibility/展示选项变化不推进 configRevision）。
- `restoreWorkspaces(workspaces)` 用两个工作区的已校验持久快照恢复用户实例（过滤 alert 定义、重写快照）；`setActiveWorkspace` 切换活动工作区并推进 configRevision；`dispose` 清空两个工作区与收藏。
- 实例归属与 Pane 布局的跨子状态写入由 `PaneManager` 在同一 `batch()` 内完成，订阅者不会看到中间态。

## 放置与位置来源

- 定义提供 `category: 'main' | 'sub'`（仅主/副图位置）与 `defaultPaneId`（`main` 或 `sub_<name>`）；`category` 只决定添加时的默认位置，不重新决定已存在实例的归属。
- `PaneManager.instances.add(definitionId, params?, placement?)`（Controller `addIndicator`、`ChartIndicatorFacade.add` 同签名）：
  - 定义不存在或 `kind === 'alert'` 时返回 `null`；
  - 显式 `placement === 'sub'` 或未给 placement 且 `category !== 'main'` 时：生成新 UUID 作为副图 Pane 插到现有 Pane 列表末尾下方，实例 `paneId` 为新 Pane；
  - 其余情况（显式 `'main'` 或未给 placement 且 `category === 'main'`）挂到固定 `MAIN_PANE_ID = 'main'`；
  - 同一事务写入默认参数（`runtime.defaultInputs` + `presentation.defaultOptions` 合并，调用方覆盖优先）与归一化后的 Pane 比例，返回新 `instanceId`。
- 调用方可以传入 `placement: 'main' | 'sub'` 覆盖定义默认位置；不能直接指定任意 `paneId`（迁移已有实例走 `move(instanceId, { kind:'pane', paneId, index? })`）。
- 未注册定义：持久配置保留实例条目；`ChartIndicatorManager` 的 `createPlan` 跳过没有 metadata 的定义（不产生计算请求与图层），定义注册后同一配置自动参与计划与投影，不猜测位置。

## Pane 布局边界

- `engine/state/paneState.ts` 独立保存每个工作区的 `paneSpecs`（`id / ratio / visible? / minHeightPx? / capabilities?`），新建工作区默认只有一个主图 Pane；Pane 的存在、顺序、高度由布局命令和恢复写入，**不由指标是否加载或实例集合派生**。空副图可以由 `addPane` 创建并保留；删除命令只在实例全部移出且 `hasPaneContent`（绘图/系统对象）为空时回收源副图。
- 布局文档的 `LayoutWorkspace.paneSpecs` 只持久化 `id / ratio / visible? / minHeightPx?`；`capabilities` 为运行时 Pane 能力，不进入布局文档。
- 轴是对象轴声明的派生结果：`captureChartProjection` 根据行情序列与指标实例生成每 Pane 的轴组声明（主图位置指标使用 `price` 组，副图按 `indicator:<indicatorId>` 组；同定义同 Pane 实例共用轴），`AxisState.synchronize` 按声明集合补齐/移除完整轴配置；轴配置本身持久化在布局工作区 `axes` 中。

## 系统绘制与数据视图

- 主行情、最新价线、价格标签、极值标记等系统绘制由 `CHART_VIEW_DEFINITIONS.systemLayers` 声明并直接注册为 Scene Layer，不属于指标实例，不进入指标目录/计算/移动/模板/标题。
- `setDataView()` 更新数据视图与活动工作区；切换视图保留各工作区中的指标配置与窗格布局，不创建伪指标实例。
- 收藏状态 `favoriteIndicatorIds` 由同一状态模块持有，见 [布局级指标收藏](./indicator-favorites.md)。

## 投影

所有实例从同一集合进入计算、轴、标题与图层投影，不保存主副图各自的挂载配置副本；详见 [指标实例的单向运行时投影](./indicator-instance-runtime.md)。
