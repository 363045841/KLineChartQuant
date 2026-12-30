# 图表右键菜单

## 触发源

右键来源判定只有一份 `resolveContextMenuSource`（`packages/vue/src/composables/chart/useDrawingContextMenu.ts`）：

- **绘图区**：用容器局部坐标调用 `DrawingInteractionController.hitTestAt(x, y)` 命中可见图元时得到 `{ kind: 'drawing', drawingId }`，否则得到 `{ kind: 'chart' }`。命中检测只使用公开 `hitTestAt`，双击图元打开设置走同一入口。
- **对象树**：只有图元行的 `contextmenu` 被接管；行携带领域身份（`PaneObjectRow.domainId`，由 `RenderObjectDescriptor.source` 透传），映射为 `{ kind: 'drawing', drawingId: source }`。指标、系统对象行返回 `null`，保留浏览器原生菜单。
- 对象树行同时存在 `objectId`（`Layer.id`，用于 Scene 寻址与 `commandsFor`）与领域身份；不从 `Layer.id` 反解领域身份，图层命名变化不影响消费侧。

来源只保留图元 id，不携带图元快照。右键打开图表或图元菜单时，若命中图元已在选中集合内则保持整组选择，否则把选择同步为该图元；右键 `pointerdown` 不进入平移、锚点或拖拽会话，因此菜单在打开瞬间快照操作范围与状态。

## 图表菜单

空白处右键打开同一 `MenuSurface` 面板，菜单项按 `group` 合并分组：重置图表、复制价格、绘制水平线、新建警报、锁定垂直光标、移除所有指标、设置。`DropMenu` 的 `context` 模式不渲染触发器，由宿主在指针处锚定；命令项右侧显示注册表提供的当前平台快捷键。

- 打开瞬间快照 `interactionState` 的 `crosshairPrice`、`crosshairIndex`、`activePaneId`；`pointerleave` 清空十字线不会让菜单动作失效。主图区内的 `mainPrice` 由指针纵坐标经价格轴反算，用于新建警报的预填价。
- 复制价格使用与图例统一的两位小数格式化；无 crosshair 时禁用。写入剪贴板失败时以 toast 提示，不中断菜单。
- 绘制水平线调用公开 `controller.createDrawing()`，使用打开瞬间快照的价格快照与 `activePaneId` 创建 `horizontal-line`，默认样式来自 `drawingKindDefaultStyle`。
- 新建警报仅在宿主允许时出现，调用宿主注入的 `createAlert(priceText)`；价格文本在打开时格式化一次。
- 锁定垂直光标只把快照的 `crosshairIndex` 交给 `controller.lockCrosshairAt()`，已锁定时调用 `unlockCrosshair()`；锁定时菜单项显示对勾。Core 保存槽位时间与周期槽距，详见 [锁定垂直光标](./crosshair-lock.md)。
- 移除所有指标调用 `controller.clearAllIndicators()`，一次删除当前工作区主图与副图实例并回收空副图；无指标时禁用。
- 「重置图表」与「设置」分别执行命令层的 `view.reset` 与 `settings.open`，与工具栏、快捷键、命令面板共用入口。

## 图元菜单

命中图元时打开：复制、克隆、时间周期可见性、锁定、隐藏、移除。所有动作走现有 `ChartController` API，不在 Vue 侧维护第二份图元状态。

- **操作范围在打开瞬间快照**：`targetIds` 固定为命中图元或整个选中集合；之后菜单动作只读该快照，不重新读取实时选中集合。目标图元从 `controller.getFullDrawings()` 按 id 读取，避免周期隐藏过滤导致快照缺失。
- **锁定状态同样快照**：按目标计算 `allLocked`，决定「锁定/解锁」文案、图标与「移除」禁用态；菜单打开期间不随实时数据变化。
- **复制与克隆语义不同**：复制调用 `copyDrawingsToClipboard(ids)`，只写内部剪贴板，不写文档、不产生撤回历史；克隆调用 `copyDrawings(ids)`，按当前视口计算偏移并生成副本，整组副本是一次撤回步骤，副本成为新的选中集合。
- **锁定、隐藏与周期可见性统一走 `applyDrawingSettings(ids, patch)`**：分别提交 `{ locked }`、`{ visible: false }`、`{ timeframeVisibility }` 批量补丁；周期规则只保存模式与参考周期，过滤比较使用 `compareKLinePeriod`，设计见 [周期可见性规则](../drawing/drawing-timeframe-visibility.md)。
- **二级菜单由 DropMenu 承载**：父项右侧显示展开标记，同一顶层面板内渲染子菜单并固定在父项右侧，空间不足时翻到左侧；复选项选择后保持菜单打开。
- **移除走批量删除**：`removeBatch(ids)` 原子删除并记一次历史；Core 会过滤仍锁定的图元，全部锁定时返回 `false`，菜单同步禁用。混合选中时只删除未锁定项，与浮动工具栏一致。
- **快捷键文案来自共享命令表**：`drawing.copy` / `drawing.clone` 等命令内部读取实时选中集合，菜单只读取其快捷键文本提供的显示，执行仍使用打开瞬间快照的 ids 调用 API。Workbench 创建并 provide 同一份命令注册表，图表根元素登记快捷键作用域。
- **分组**：复制/克隆一组，时间周期可见性/锁定/隐藏一组，移除单独一组。

## 边界

- 菜单覆盖绘图区与对象树图元行；指标/系统对象行不接管右键，价格轴区域不弹出该菜单。
- 行内编辑控件（`input`、`textarea`、可编辑区域）内的右键不拦截，保留浏览器原生文本菜单。
- `hitTestAt` 只命中当前 Pane、当前工作区和可见图元；锁定图元仍可命中，因此可右键解锁。
- 绘图工具激活时右键同样按命中打开图元菜单；克隆会取消当前绘制会话，其余动作不改变会话。
- 图元菜单不提供粘贴与显示全部；粘贴走命令层，恢复显示走工具栏的全局可见性入口。
