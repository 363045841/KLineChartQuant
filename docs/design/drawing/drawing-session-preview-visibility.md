# 绘制会话预览的可见性

本文规定绘制中的预览图元在标的、工作区、Pane 与周期过滤下的投影行为；不覆盖正式图元的文档与历史规则。

## 预览归属

绘制中的 `PREVIEW_ID`（`__preview__`）只存在于 `DrawingSessionOverlay`，不写入 `DrawingDocument`、选择集合或撤回历史。`PreviewRenderer.buildPreview()` 在写入会话 overlay 前填入当前 `paneId`、当前绘图 `workspaceId`，并在存在主品种时写入当前 `symbolKey`：

- 有主品种时，预览与该标的正式图元使用同一 `symbolKey` 归属，通过 `DrawingStore` / `isDrawingInScope` 的作用域过滤。
- 无主品种（`symbolKey === undefined`）时，预览保持未绑定标的；`belongsToDrawingSymbol` 在作用域 `symbolKey` 也为 `undefined` 时只放行未绑定标的对象。
- 正式图元与显式绑定其他标的的预览仍按 `symbolKey` 过滤，不因预览身份放宽归属约束；未绑定的用户正式图元不会出现在任何具体标的下。

## 首点与跟随

- 多锚点工具每次累积未完成的落点后立即构造预览；首点与跟随点初始重合，后续 `pointermove` 保持已确认锚点并更新跟随点。
- 锚点未齐时由 `resolveShapeGeometry` 把已落锚点按顺序连成折线；锚点齐了才交给形状的 `geometry`。预览同样经过 Pane、工作区、标的、周期、坐标有效性与可见区间裁剪。
- 预览在 `frameProjection` 中按 `selected || id === PREVIEW_ID` 显示锚点手柄，保证首点立即可见；它不进入 `snapLines`（只有 committed 层收集磁吸线段）。
- 预览继续只写会话 overlay，渲染到会话层；绘制完成、取消、切换工具或窗口失去焦点时沿用会话清理逻辑移除预览，提交时以正式图元写入文档并由文档规范化重新计算样式。

## 边界

- 预览不参与命中、框选、拖拽源或 Agent 列表；`DrawingSessionOverlay.getNonPreview()` 排除预览。
- 预览对象不持久化；`DrawingDocument.replaceDrawings` 会过滤 `PREVIEW_ID`，导入/存档不能注入预览。
- 预览颜色与样式在帧投影中同样经过 `resolveDrawingColors` / `resolveDrawingStyle`，不绕过颜色边界。
