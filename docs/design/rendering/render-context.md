# RenderContext 子契约划分

`RenderContext` 由 7 个职责子契约组合而成，序列数据类型统一为 `ChartSeriesDatum = KLineData | TimeShareData`；子契约经 `foundation/plugin` 类型出口导出，供渲染器按需声明窄依赖与测试替身复用。

| 子契约 | 职责 |
| --- | --- |
| `RenderDataContext` | 序列数据（`ReadonlyArray<ChartSeriesDatum>`）、数据视图、周期、时区与坐标服务、对比数据、时间轴刻度、分时几何与昨收基准 |
| `RenderGeometryContext` | Pane、视口、槽位网格、K 线位置/中心/宽度、缩放级别、数据空间变换 |
| `RenderAxisContext` | 本帧轴标签、轴刻度、范围带与刻度样式 |
| `RenderOverlayContext` | 十字线索引、标记、绘图帧投影、交互几何 |
| `RenderIndicatorContext` | 指标帧快照、Scene Renderer |
| `RenderSurfaceContext` | 主图 / 绘图 / 覆盖层 / 轴 Canvas2D 上下文 |
| `RenderThemeContext` | 主题、亚洲市场约定、颜色预设与用户设置 |

`RenderContext` 组合以上全部，是 `draw(context)` 与帧构造处的静态类型；运行时构造一次完整对象，渲染器只需部分能力时参数声明对应子契约。绑定轴的渲染器使用 `BoundRenderContext` / `BoundPrimitiveRenderContext`（在子契约基础上附加 `axis` 绑定），不直接猜测 Pane 主轴。

## 边界

- 帧构建、Scene 绘制与时间轴绘制只消费子契约字段，不新增平行上下文类型。
- 子契约字段只描述本帧快照；渲染器不把它们写回 StateKernel，状态变更必须经领域命令。
- 类型收窄使用判别联合或运行时数组守卫（如 `isKLineDataArray`），禁止 `as unknown` 断言掩盖数据类型。
