# 绘图适配器 Port 划分

本文规定绘图协作者依赖的适配器端口及边界；不描述各方法内部实现。

## Port 划分

`DrawingChartAdapter` 由三个职责 port 组合而成，组合类型只用于 `ChartController` 边界与确实需要全部能力的 `DrawingInteractionController`。Port 定义在 `packages/core/src/controllers/types.ts`，并由 `controllers/index.ts` 导出。

| Port | 职责 |
| --- | --- |
| `DrawingDocumentPort` | 图元文档读写（创建、复制、更新、拖拽提交、设置读写、删除、批量移除、清空、替换）、选中集合读写、工具/工具栏状态、磁吸/连续绘制/全局锁读取与写入 |
| `DrawingViewportPort` | 当前 Pane 的 `FrameCoordinates`/视口/宽高与 DPR、行情与绘图数据点、逻辑索引↔时间戳↔像素↔价格换算、工作区/标的/周期、当前帧 `DrawingFrame` 快照、Pane 元数据查询、磁吸线段与指标值、当前主题颜色解析器 |
| `DrawingSessionPort` | 会话态通知：`requestDraw?()`、`freezeHoverTarget?()` / `unfreezeHoverTarget?()`（拖拽期间冻结/解冻悬停目标），不写 Kernel |

`DrawingChartAdapter = DrawingDocumentPort & DrawingViewportPort & DrawingSessionPort`；`ChartController extends DrawingChartAdapter`。

## 协作者依赖

| 协作者 | 最小依赖 |
| --- | --- |
| `DrawingInteractionController` | `DrawingChartAdapter`（需要文档操作 + 视口坐标 + 会话通知） |
| `DrawingSessionOverlay` | `DrawingDocumentPort & DrawingSessionPort` |
| `DrawingStore` | 只读信号/查询依赖（`drawings$`、`selectedDrawingIds$`、`getOverlay`、`getIndicatorDrawings`） |
| `HitTester` | `DrawingViewportPort`（含 `getDrawingFrame(paneId)` 共享帧快照） |
| `coordinateUtils` | `DrawingViewportPort` |
| `copyPlacement` | `DrawingViewportPort` |
| `magnet`（`snapPointer`） | `DrawingViewportPort` + `MagnetSnapConfig.sources` 两个候选查询 |
| `selectionMarquee` | `DrawingViewportPort` |
| `DragHandler` | `DrawingViewportPort` |

## 边界

- Port 只是 `controllers/types.ts` 的类型拆分；`createChartController` 返回的 `ChartController` 同时满足三个 port，运行时行为不变，Vue / Angular / React 适配层不受影响。
- 三个 port 从 `controllers/index.ts` 导出，供窄依赖消费方与测试替身使用；共享测试替身集中在 `engine/drawing/__tests__/helpers/drawingTestKit.ts`，不各自复制契约。
- `DrawingChartAdapter` 名称保留为组合别名，避免跨包 import 断裂。
