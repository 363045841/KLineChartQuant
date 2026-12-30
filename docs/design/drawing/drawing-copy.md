# 图元复制、粘贴与克隆

本文规定绘图图元的复制入口、落点解析和唯一克隆实现；不覆盖跨图表共享或指标对象生命周期。

## 入口

- **复制到剪贴板**：Canvas Toolbar / 右键菜单复制与 `Mod+C` 调用 `ChartController.copyDrawingsToClipboard(ids)`，把选中图元快照写入该 `ChartController` 实例的内部剪贴板（`hasDrawingClipboard` 只读信号）；不写文档、不产生撤回历史。
- **粘贴**：`Mod+V` / 右键菜单调用 `pasteDrawings()`，从内部剪贴板取源快照，按当前视口解析落点后克隆；原图元已删除时仍可粘贴。
- **立即复制**：Canvas Toolbar / 右键菜单调用 `copyDrawings(ids)`，按当前视口偏移立即生成副本，不依赖剪贴板。
- **Ctrl/Meta 拖动复制**：光标工具下按住 Ctrl/Meta 拖动图元，越过 4px 阈值后生成真实副本并转入普通拖拽；原图元不动。交互层调用 `DrawingDocument.duplicateDrawings`（显式锚点），再走既有 `DragHandler` / `commitDrags`；交互层不生成 ID、不持有未提交图元。复制与后续拖动各记一条历史。
- Agent 不提供复制/克隆工具；剪贴板按图表实例隔离，不跨图表共享。

## 落点

剪贴板粘贴与 `copyDrawings` 共用 `geometry/impl/copyPlacement.ts` 的 `resolveCopyPlacements`：

- 默认向右偏移约 16 CSS 逻辑像素（换算为最接近该距离的整槽位距离，至少移动一槽），向下偏移 48 CSS 逻辑像素的价格距离。
- 对正向与反向偏移分别汇总全部锚点的出界量，时间轴与价格轴各自选择出界更少的方向；跨度超过视口时仍对所有图元使用共同位移，保留组内相对位置。
- 水平锚点只改价格，垂直锚点只改时间，点锚点按解析出的时间/价格换算；任一图元/锚点不可投影或无法解析时整批返回空，不写入文档。
- Ctrl 拖动复制不使用偏移策略：副本直接使用原锚点快照创建，立即进入普通拖拽，最终位置由指针决定。

## 模型边界

- `DrawingDocument.duplicateDrawings(placements)` 是唯一克隆实现：校验 Pane 存在与锚点合法，为图元与锚点分配全新 ID；副本强制 `visible: true`、`locked: false`，写入当前 `workspaceId` 与当前 `symbolKey`；源快照可以已不在文档中。整组副本与选中集合通过 `createAndSelect` 在一个状态快照中发布并记录一条历史。
- `ChartController.copyDrawings(ids)` 先按当前文档解析源图元（缺失、重复或跨工作区返回空），解析落点后经 `DrawingCommands.duplicate` 提交；`pasteDrawings` 直接使用内部剪贴板快照经同一命令提交；`ChartController.duplicateDrawings(placements)` 供交互层提交显式锚点副本。
- 克隆不修改剪贴板内容；副本的 `zIndex` 沿用源模型字段，最终显示层序由帧排序决定；副本成为当前选择。
