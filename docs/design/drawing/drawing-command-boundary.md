# 绘图写入边界

本文规定已确认图元、选择状态与 Agent 工具的唯一写入路径；不覆盖具体绘图几何与交互细节。

## DrawingCommands 是唯一提交写原语

`DrawingCommands`（`model/impl/DrawingCommands.ts`）是已确认绘图的唯一写原语，拥有有序副作用：领域模型写入 → `DrawingHistory` 记录/比较 → `requestDraw`。覆盖：

- create / duplicate / update / updateFromInput / commitDrag / commitDrags / remove / removeBatch / clear / importDrawings（可撤回事务）以及外部权威同步 `syncExternalDrawings`（替换文档并重设历史基线，不可撤回）；
- readSettings / applySettings / moveToIndex（设置与层级写操作同样经历史与重绘）。

每次成功且产生差异的写操作恰好记录一条历史并请求一次重绘；未命中的 update/remove 目标不重绘。Controller、UI 交互与 Agent 工具共用同一个 `DrawingCommands` 与 `DrawingDocument` 实例（Chart 持有）；`ChartDrawingFacade` 与 `DrawingChartAdapter` 只是转发/适配，不复制写路径。新写入集成只能依赖 `DrawingCommands`，不得直接调用 `DrawingDocument` 写方法。

## 创建与选择原子性

- 创建图元与选择新图元在同一次原子快照中提交：`DrawingDocument.createAndSelect` 在单个 `batch()` 内调用公共对象服务 `createMany`（一次 `commitDocument`）并 `setSelectedDrawingIds`。选择由创建操作本身产生，不依赖 UI 后续副作用；UI、Controller 与 Agent 创建结果一致。
- 创建替换当前选择。需要保留既有多选的调用方不能通过 create 做到，选择变更始终经 kernel 的 `setSelectedDrawingIds` action。
- 绘图工具自动复位必须在 create 调用之前完成：把工具切回 `cursor` 会触发 `applyToolSession` 清空选择，因此交互层先切换工具（非连续绘制时）并移除预览，再调用 create，使新图元保持选中。
- `duplicateDrawings` 同样经 `createAndSelect` 原子发布整组副本与选择，并作为一步历史提交。

## DrawingDocument 边界

- `kernel.drawing.readonly.drawings` 是已确认图元的唯一 SSOT；Scene 渲染只读该状态与会话 overlay 的投影。`selectedDrawingIds` 由 `drawingState` 单独持有。
- `DrawingDocument` 是校验与状态提交的领域服务：提供 list/get/listCurrent、createDrawing、updateDrawing、updateDrawingFromInput、commitDrawingDrag(s)、duplicateDrawings、readSettings/applySettings、reorderDrawings、removeDrawing/removeBatch、clearDrawings、replaceDrawings、snapshot/restoreSnapshot。`replaceDrawings` 只服务受控导入/外部同步；`restoreSnapshot` 只供历史回放，不重新解析锚点或锁定策略。
- `drawingState.actions` 只有 `commitDocument(drawings, selectedIds)`、`setDrawings`、`setSelectedDrawingIds`、`clearDrawings` 与工具栏动作（setDrawingTool/setMagnetMode/setContinuousDrawing/setGlobalDrawingLock）；`commitDocument` 原子写入不可变图元快照与过滤后的选中 id（去重、冻结、仅保留现存可见可交互图元）。
- `DrawingDocument` 不依赖 DOM，不做 pointer 坐标换算与渲染；锚点 API 使用 `time + price`（或脚本 `logicalIndex`），派生渲染坐标不暴露给调用方。
- `__preview__` 只属于 `DrawingSessionOverlay`，不能通过声明式 CRUD 持久化、列出或暴露给 Agent；`replaceDrawings` 会剥离预览 ID。
- `DrawingInteractionController` 只持有 preview、拖拽覆盖、锚点采集、指针会话与命中检测；确认创建、拖拽提交、设置修改、复制与删除全部委托 adapter/领域命令。

```text
pointer 交互 / Controller API / Agent Tool
                 |
                 v
           DrawingCommands ──> DrawingHistory / requestDraw
                 |
                 v
           DrawingDocument
                 |
                 v
       drawingState（drawings + selectedDrawingIds）
                 |
                 v
         kernel.drawing -> Scene 投影
```

## Agent Tool 边界

`features/agent/tools/impl/drawings.ts` 以纯数据声明以下工具，并委托同一组 `DrawingDocument` / `DrawingCommands`；Agent 只是领域图元模型的协议适配层，详细契约见 [Agent 图元契约](../agent/agent-drawing-contract.md)：

- `drawings_list`（read）：返回 `{ timezone, period, drawings }`。每个图元从 `DrawingObject` 派生并补齐 `row`（显示行）与 `visibleInCurrentPeriod`，包含 `id`、`kind`、`row`、`anchors`、`style`、`params`、`labels`、`text`、`extend`、`visible`、`locked`、`zIndex`、`timeframeVisibility`。`row` 是窗格身份（0 为最上面一行，主图可在任意行），`id` 由系统分配。
- `drawings_write`（write）：按 `action` 分发：
  - `create`：需要 `row`、`kind`、与种类匹配的锚点与 `style.stroke`，可带 `params`、`labels`、`text`、`visible`、`locked`、`zIndex`、`timeframeVisibility`；返回完整图元视图。
  - `update`：需要 `drawingId` 且至少一个可写字段（`style / params / labels / text / visible / locked / zIndex / timeframeVisibility`）；`labels` 按目标合并（省略保留、`null` 删除），`text` 按字段合并；不接受 `anchors`，几何变化通过 delete 再 create。
  - `delete`：按 `drawingId` 删除并返回被删视图。
- 锚点时间使用图表时区 RFC 3339（日线及以上允许日期简写），命令入口解析为时间戳；写入不做槽位吸附。窗格使用显示行号，由 Core 解析为 Pane，调用方不接触 `paneId`。浏览器 Agent 工具表在会话内固定；plan 模式在执行期按 `effect: 'write'` 拒绝写调用。Agent 不暴露复制/克隆工具。
- 非法 kind、锚点数量/轴不匹配、未知参数键、非法标签目标或未知 row 在领域边界显式失败并给出可修正信息；工具层不维护第二套校验表。
