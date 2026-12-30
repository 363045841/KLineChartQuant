# 绘图分层与会话重绘

本文规定用户正式图元、指标图元与绘图会话图元的分层目标、画布生命周期和失效条件；不覆盖渲染后端内部实现。

## 分层与目标

- 每个 Pane 常驻 `mainCanvas`、`overlayCanvas`、右轴 canvas；用户正式图元的 `drawingCanvas` 为按需表面，仅当该 Pane 存在用户正式图元原语（或自定义 drawing 层）时由 `PaneRenderer.ensureDrawingContext` 创建，位于 main 之上、overlay 之下。隐藏 Pane 释放按需表面并将常驻表面后备存储归零。
- 用户正式图元按图元拆分为 Scene 渲染对象层（`createDrawingObjectLayers` 为当前作用域中的用户图元各挂一条 `RenderObject`，`role: 'drawing'`，携带对象树命令面，提交该图元的原语切片）。聚合 `drawingProjection` / `drawingRenderer` 只保留手柄等交互装饰；轴标签与范围带来自同一帧投影。
- 指标图元走 `indicatorDrawingRenderer`（`role: 'content'`）：原语并入 main 目标，不为 PVP/SVP 等指标额外分配整幅 drawing 画布。`DrawingStore` 通过 `DrawingSource`（`user | indicator | all`）区分两类来源。
- 会话层 `drawingSessionRenderer`（`role: 'overlay'`）消费 `sessionDrawingProjection`：拖拽覆盖、绘图预览、框选 marquee 与磁吸命中点，绘制到 Pane 的 `overlayCanvas`，每次会话更新独立清屏重绘。
- 每个 Pane 的 Canvas 生命周期由 `PaneRenderer` 统一管理尺寸与 DPR；用户图元进入对象树与 `DrawingCommands` 命令面（显隐、锁定、删除、同 Pane 排序），状态不在图层上复制。

## 失效与复用

- `DrawingStore.getCommittedPaintVersion()` 由文档引用、选中集合与覆盖成员 ID 组成；拖拽覆盖的坐标变化不改变成员 ID，因此连续移动不使正式层失效，只重投影/清屏/绘制会话层并复用正式层像素。
- 正式层版本由文档引用、选中集合、覆盖成员 ID、指标渲染快照/实例列表、主题/涨跌约定/配色覆盖等共同决定；变化时重新投影正式层并绘制。首次拖拽时正式层排除被覆盖的同 ID 图元并清除原位置；抬起提交文档并移除覆盖后在最终位置重画；取消会话在原位置恢复。
- 帧去重不比较多份外层数组副本，而比较稳定引用与成员 ID；会话层按覆盖内容即时重绘。行情、缩放、视口、布局、主题或 DPR 变化时重新投影正式层；重建 Pane 或画布上下文变化使旧投影缓存失效。
- 正式投影与会话投影的轴标签合并在同一帧收集；拖动中的价格/时间范围带跟随临时坐标。
- 独立层不意味着每个图元一张画布：每个 Pane 至多一张按需正式图元画布，现有 overlay 表面承担会话图元与十字线。
