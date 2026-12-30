# PaneManager 领域边界

本文规定 Pane 容器与指标实例归属的唯一领域写入口及其命令面；布局状态与像素几何的投影规则见 [Pane 配置、几何与指标实例的边界](pane-layout-state-boundaries.md)。

## 写入口

`PaneManager`（`packages/core/src/engine/pane/impl/paneManager.ts`）是 Pane 领域唯一写边界，提供两个命令面：

- `actions`（`PaneLayoutCommands`）：`addPane(anchorPaneId, placement)`、`updatePane(paneId, patch)`、`movePane(paneId, targetIndex)`、`reorderPanes(paneIds)`、`removePane(paneId)`、`clearPanes()`、`importLayout(specs)`、`getLayoutSpecs()`、`hasPane(paneId)`。布局命令只管理容器顺序、比例、最小高度与可见性，不解释指标能力或实例身份。
- `instances`（`IndicatorInstanceCommands`）：`add(definitionId, params?, placement?)`、`move(instanceId, target)`、`remove(instanceId)`、`removeByDefinition(definitionId)`、`clear()`、`update(instanceId, patch)`。实例身份与所属容器由领域分配，调用方不生成 id；`move` 目标必须给 `paneId`，`index` 是同 Pane 内的可选取位。

`ChartPaneLayout` 只接收 Kernel Pane 快照做 DOM/Renderer 投影，不反向写规格或比例；业务 UI、控制器、Agent 与图例共用 PaneManager 的命令面。`ChartPaneFacade` 只暴露 Pane 容器布局命令与边界拖拽会话创建，指标实例命令由 `ChartIndicatorFacade` 委托同一 `PaneManager.instances`；公开面不提供直接替换副图指标、按像素 delta 改写布局或绕开 PaneManager 的旁路入口，拖拽结果由交互层换算后提交 `update` / 拖拽会话。

## 规则与原子性

- 创建实例：`add` 遇到未注册定义或警报定义返回 `null`；`placement` 缺省时 `category === 'main'` 的定义落主图，其余落新副图；主图身份固定为 `MAIN_PANE_ID`，不依赖 Pane 数组首项；新副图创建后使用当前布局快照归一化分配比例；输入参数与定义默认输入合并。实例写入与 Pane 规格写入在同一个 `batch()` 中提交。
- 归属与回收：实例迁移先解析目标 Pane（不存在抛 `NOT_REGISTERED`），源副图在移出最后一个实例且不承载系统对象或当前品种绘图（`hasPaneContent`）时回收；同 Pane 移动只按 `ordinal` 重排并拒绝空洞/越界。`remove` / `removeByDefinition` / `clear` 删除实例与空副图在同一 `batch()` 内提交；`clearPanes` 只清理不承载系统对象/绘图内容的 Pane 中的指标。`removePane` 拒绝删除最后一个 Pane 或仍有内容/系统对象的 Pane，删除时一并清理该 Pane 的用户指标。
- 布局更新：`updatePane` 拒绝非有限或非正 `ratio` / `minHeightPx`，忽略对 `id` 的修改，配置未变化时不发布；`movePane` 夹取合法索引；`reorderPanes` 要求传入完整且唯一的 Pane 身份集合，一次提交完整顺序，不额外强制主图位于索引 0；`removePane` 后归一化剩余可见 Pane 比例。
- 完整布局导入：`importLayout(specs)` 只用于受控配置导入（例如 `Chart.updateOptions({ panes })`），拒绝空列表或重复 Pane id；以调用方快照为准、按传入 `ratio` 归一化（非有限比例按 `1`），删除被省略 Pane 内不属于保留 Pane 的用户指标实例；它不是 Agent 或 UI 的日常修改 API。
- Pane 配置比较由 `paneSpecsEqual` 负责，覆盖顺序、id、ratio、visible、minHeightPx 与 `capabilities`，`PaneState.writeActive` 在配置完全相同时不发布通知；`PaneManager` 的比例归一化与 `normalizeVisiblePaneRatios` 共用同一纯函数（隐藏 Pane 保留配置权重、不参与可见比例归一化）。

## 投影与 Agent 边界

- `ChartStateKernel.actions.setPaneRatios` / `commitPaneLayout` 是内核底层状态写入，由 `PaneManager` 以及既有恢复入口调用；领域修改统一经 `PaneManager.actions`，几何由 `RuntimeProjectionCoordinator` 计算并一次写入 `PaneState.setGeometry`，不在 PaneManager 中计算像素。
- Agent 看到的是指标实例而不是 Pane：`indicators_list` / `indicators_write`（add / update / move / remove / clear）按 `indicator`、`row`（0 为顶层，主图可在任意行）与 `order` 寻址，输入不含 `instanceId`、`paneId` 或 `ordinal`；领域分配身份并把 `main` / `sub` 意图换算成 Pane 分配。
- `ChartIndicatorFacade` 是实例命令的公开面，提供 `add` / `update` / `move` / `remove` / `removeByDefinition` / `clear` 与只读 `instances` / `subPanes` 派生信号，并统一在归属变化、删除与导入时重置绘图历史；它不暴露直接修改 Pane 的入口。
