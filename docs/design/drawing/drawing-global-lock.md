# 全局绘图锁定

本文规定全局绘图锁定与图元自身 `locked` 的关系、有效移动锁判定及所有强制点；不覆盖指标图元交互禁用与其它锁定概念。

## 判定

- 全局绘图锁定是 `kernel.drawing` 工具栏快照中的独立布尔信号 `globalDrawingLock`（唯一可写载体是 `DrawingStateModule` 的工具栏；`ChartDrawingFacade.setGlobalLock` 写入，随布局 `interaction` 快照持久化）。
- 全局锁与单个图元 `locked` 正交：打开全局锁**不改写任何图元的 `locked`**，只冻结几何移动；关闭全局锁后各图元保留自身锁定状态。
- 判定集中在 `model/impl/drawingAccess.ts`：
  - `isDrawingLocked(drawing)` = `drawing.locked === true`；
  - `isDrawingMovementLocked(drawing, globalLocked)` = `globalLocked || isDrawingLocked(drawing)`。
- 交互层通过 `DrawingChartAdapter.isGlobalDrawingLocked()` 读取 Kernel 状态，模型层直接读 `drawingState.readonly.globalDrawingLock`。

## 门禁范围

**移动被冻结**（走 `isDrawingMovementLocked`）：

- `DrawingInteractionController.startDrag`：移动被锁的图元不进入拖拽（整组主体拖拽只带未锁定成员；全部被锁则不开始拖拽）。
- `DrawingInteractionController.startDuplicatePending`：Ctrl/Meta 拖拽复制目标中的移动锁图元被排除；无可用目标时退回选择切换。
- `DrawingDocument.updateDrawing`：移动被锁时只有锚点完全一致的完整快照可通过，锚点变化返回 `null`。
- `DrawingDocument.updateDrawingFromInput`：带 `anchors` 的声明式 patch 返回 `null`。
- `DrawingDocument.applySettings`：patch 包含 `anchors` 且任一目标移动被锁时整批返回空结果。
- `DrawingDocument.commitDrawingDrag` / `commitDrawingDrags`：任一目标移动被锁时整批拒绝（返回 `null` / 空数组）。

**不冻结**：

- 删除（`removeDrawing` / `removeBatch`）只看图元自身 `isDrawingLocked`，全局锁不参与；`removeBatch` 对混合集合只移除未锁定项。
- 用户导入与 undo/redo 历史回放（`restoreSnapshot` / `commitDocument`）绕过锁定策略。
- 样式、参数、标签、文字、显隐、zIndex、文本、`locked` 本身等非几何更新照常可写（锁定图元可解锁）。
- 命中、悬停、选择与框选照常包含被全局锁定的图元（`getSelectableDrawings` 只过滤可见与非指标；选中快照保留可交互图元）。

## 边界

- 全局锁只作用于用户绘图；指标输出图元由 `ownerId` 禁用全部交互，不使用用户锁模型。
- 仅在 `drawingAccess.ts` 判定锁语义；新增移动类入口必须调用 `isDrawingMovementLocked`，删除类入口调用 `isDrawingLocked`，避免策略散落。
