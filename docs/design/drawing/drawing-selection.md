# 绘图选择、框选与多选

本文规定绘图选中状态、指针会话、框选、批量设置与 Agent 上下文的单一来源；不覆盖各形状的具体几何。

## 选择状态

- 选中集合由 `kernel.drawing.readonly.selectedDrawingIds` 单独持有，不写入 `DrawingObject`，不保留单选 id 或主选中 id。
- 选中快照始终去重、冻结，并且只包含现存、可见、可交互（无 `ownerId`）的图元 id；图元替换、删除、清空、显隐变化在同一次 `batch()` 内同步图元与选中数组（`commitDocument` / `setSelectedDrawingIds`）。
- UI 与命令通过 `selectedDrawingIds` 判断选择状态；交互工具栏的选中操作不写入绘图文档历史。

## 指针会话与选择规则

`DrawingInteractionController` 用单一 `DrawingPointerSession` 状态机仲裁交互：

```ts
type DrawingPointerSession =
  | { kind: 'idle' }
  | { kind: 'marquee'; marquee: DrawingSelectionMarquee }
  | { kind: 'duplicate-pending'; pending: DuplicatePending }
  | { kind: 'drag' }
  | { kind: 'place-drag'; tool: DrawingKind; origin: DrawingPointerAnchor }
```

- `pointermove` / `pointerup` 只按当前会话分发；`pointerActive` 由会话类型派生。
- 光标工具下，命中图元（非背景填充）时：未选中则收敛为该图元并开始拖拽；Shift 点击立即切换该图元选中状态且不拖动；Ctrl/Meta 进入 `duplicate-pending`：位移未超过 4px 时松开等同 Ctrl 点击切换选中；越过阈值且仍在原 Pane 内时生成真实副本并转为普通 `drag`，原图元不动。命中背景填充不消费指针，按空白点击处理并交还图表平移。
- 空白点击在无修饰键时清空选择；Ctrl/Meta/Shift 空白点击保留当前选择。锁定（自身 `locked` 或全局锁）的图元不进入拖拽/副本拖拽，但可被选择、切换选中和非几何修改。
- 框选工具 `box-select` 在 idle 时先尝试命中已选图元（非背景）进入拖拽；未命中或命中未选图元/背景才进入 `marquee`。
- 多选后拖动已选图元的线段或主体，`DragHandler` 以全部选中图元建立同一拖拽快照并施加共同屏幕位移（受数据边界约束时取最小可用位移）；拖动只写会话 overlay，松开经批量拖拽命令原子提交。命中锚点只拖动该图元锚点。

## 框选

- `box-select` 是独立 `DrawingToolId`。框选期间控制器持有会话内 `DrawingSelectionMarquee`（Pane 局部逻辑像素），不写 StateKernel、不进入图元列表、不进入历史快照。
- 框选仅作用于起始 Pane。松开时只取该 Pane、当前工作区、标的与周期的可见图元的可见线段（`HitTester.getDrawingLineSegments` / `selectionMarquee.ts`），任一可见线段与选区相交即命中；选区不足最小面积（3px）按空白点击处理。
- 所有命中图元按 Ctrl 点击的 toggle 规则原子更新（已选移出、未选加入、其他保持）。纯函数位于 `session/impl/DrawingSelection.ts`：`clearDrawingSelection()` 与 `toggleDrawingSelection(selectedIds, targetIds)`；交互控制器只调用它们并写回 `setSelectedDrawingIds`。
- 框选只选择线段与主体；命中背景填充不算框选命中。

## 渲染

- 绘图帧投影由 `projectDrawingsForFrame(store, definitions, context, ...)` 生成 `DrawingFrameProjection`（primitives、轴标签、范围带、磁吸线段）；场景在投影后绘制，renderer 只读结果，不在 `draw()` 修改 `RenderContext`。
- 选中态不再改写 primitive 样式；选中反馈通过锚点/中点手柄、轴标签与范围带呈现，逐元素颜色保持不变。`DrawingStore.getSelectedIds()` 只返回文档中仍可交互的选中 id；`projectDrawingsForFrame` 仅为选中图元投影轴标签/范围带。
- 轴标签按形状 `axisLabels` 语义投影，不靠锚点坐标猜测：`both` 同时投影价格与时间；`price`（水平线/射线）只投影价格标签且不要求锚点时间在可视范围内；`time`（垂直线）只投影时间标签。
- 框选状态在 `projectDrawingsForFrame` 追加为一个 `AreaPrimitive` + 四个虚线 `LinePrimitive`，走公共 primitive 管线（drawing/overlay 目标），不创建 DOM 遮罩、额外 canvas 或伪造 rectangle；颜色使用 `selectionFill` / `selectionStroke` Token，填充在会话几何中合成 0.15 alpha。

## 批量属性

- 批量设置唯一入口是 `DrawingDocument.readSettings(ids)` + `DrawingDocument.applySettings(ids, patch)`（经 `DrawingCommands.applySettings` 记一步历史并请求重绘）。可写字段来自所选图元的 `settings()` schema 交集，`batchable: false` 的字段（`labels`、`text`、`anchors`、`positionLevels` 等）不参与多选；未知路径或非交集字段整笔抛 `INVALID_PARAM`，不部分生效。
- `visible`、`locked`、`timeframeVisibility` 是所有图元共有字段，可直接批量更新；锁定图元同样接受非几何字段更新。`zIndex` 不是设置字段，层级排序只能通过 `DrawingCommands.moveToIndex` / `DrawingDocument.reorderDrawings`（按完整 ID 顺序重排，指标图元不参与）。
- 批量几何变更（锚点）被移动锁拒绝时整批返回空；`removeBatch(ids)` 先校验存在性，只移除未锁定项（详见 [全局绘图锁定](./drawing-global-lock.md)）。
- 交互拖拽传递已解析 `PersistedDrawingAnchor`，由 `commitDrawingDrag(s)` 直接提交；外部声明式 `DrawingAnchorInput` 只用于创建/`updateFromInput`，二者不相互伪装转换。

## Agent 上下文

- Core 的 `ChartAgentContextSnapshot.drawingSelection` 无选择为 `null`；有选择时包含 `selectedIds` 及按该顺序投影的图元快照（缺失或不在布局行中的图元跳过）。
- Vue Browser Bridge 将其转换为 `drawing-selection` ContextItem，仅暴露 `selectedIds` 与每图元的 `id / kind / row / visible / locked? / zIndex? / anchors / style`；不暴露渲染坐标、预览图元或内部索引。
