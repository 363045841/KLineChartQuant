# 斐波那契锚点视觉

本文规定三种水平 Fib（回撤、扩展、趋势扩展）在锚点上的辅助视觉与选中态坐标读数；不改变档位线、读数、填充带与参数模型。

## 视觉元素

| 元素 | 形态 | 作用 |
| --- | --- | --- |
| 锚点连线 | 相邻锚点之间虚线（回撤/扩展 1 段，趋势扩展 2 段） | 表达取点顺序与方向 |
| 0%~100% 竖线 | 每个锚点一条竖直引导线，连接该口径的 0% 与 100% 档位价 | 把锚点与档位对齐 |
| 短水平虚线 | 每个锚点向左右各延伸 12px（`FIB_ANCHOR_LEAD_HALF_LENGTH`） | 标出锚点所在水平位置，同时避免长距离命中热区 |
| 锚点坐标文本 | 两行「日期 + 价格」，贴锚点右下 | 选中或创建预览时读取取点坐标 |

- 四项统一使用引导色 `DRAWING_GUIDE_COLOR`（`#787b86`，定义在 `foundation/tokens/drawingColors.ts`），与档位调色板、方向色、校验色并列；连线/短虚线/竖线按虚或实线绘制，不继承图元描边。
- 锚点连线/竖线/短虚线进入 `ShapeGeometry.segments`，参与命中与磁吸；命中半径仍是 `LINE_HIT_RADIUS = 6`，短虚线因此只增加 ±12px 可点区，不横贯档位宽度。
- 坐标文本只走 `ShapeGeometry.selectionTexts`：形状仅在 `projection.selected || projection.preview` 时产出，帧投影把它转为普通 text 图元绘制；`texts / segments / areas / outlines` 是唯一可交互本体，`HitTester` 不读取 `selectionTexts`，因此选中读数天然不成为热区或标签目标，也不携带 `selectionOnly` 字段。
- `resolveAnchorCoordinateLayout` 决定坐标文本落点：右下优先（避开左端上方档位读数），贴边时翻向，仍超宽则贴左边缘由渲染裁剪。文字宽高统一来自 `DrawingProjection.measureText`（帧快照注入与渲染同字体的 `measureDrawingText`，无 DOM 时确定性估算）；`labelLayout.ts` 的 `measureTextBlock` / `textBlockHeight` / `TEXT_LINE_HEIGHT_RATIO` 与字体拼装 `drawingTextFont` 共用一份度量与行距；字号取 `DEFAULT_DRAWING_FONT_SIZE`。
- 帧快照 `DrawingFrame`（`geometry/impl/drawingFrame.ts`）统一提供锚点解析、轴选择、颜色解析、`DrawingProjection`、时间 formatter（`formatDrawingTime`）与文字度量；`ChartRenderer` 暴露当前帧快照，命中经 `DrawingViewportPort.getDrawingFrame(paneId)` 复用同一份，不为命中自建坐标投影。

## 与对数坐标、extent、命中的关系

- **对数口径**：竖线端点与档位线都调用 `fibLevelPrice`（`params.logScale` 生效且轴为对数时走 `logarithmicLevelPrice`，否则 `levelPrice`），`params.logScale` 的轴门控在 `resolveShapeGeometry` 统一完成；竖线始终与档位线重合。
- **趋势扩展**：三条竖线都取 C 口径的 0%~100% 档位价（0% = C 价，100% = `C + (B − A)` 或等比口径）；A、B 竖线按自身锚点 X 定位，不要求穿过 A/B 自身价格。
- **extent**：四项都落在锚点 X 包围盒内，不改变 `anchorExtent` 的范围判定，也不把档位线改成向右无界。
- **价格范围**：坐标文本与引导线不进入 `priceRange`，自动缩放仍只由档位价与锚点价决定。
- **命中与磁吸**：连线、竖线、短虚线进入命中与磁吸候选；选中反馈仍由锚点手柄与轴标注承担。

## 关键契约

- `ShapeGeometry.selectionTexts` 通道只装选中/预览坐标读数；帧投影转换、命中几何忽略。
- `DrawingProjection` 必填 `formatTime(timestamp)` 与 `measureText`，布局、命中与绘制共用同一度量。
- `DrawingViewportPort.getDrawingFrame(paneId)` 提供帧级绘图输入；命中与渲染共享 `DrawingFrame`。
- `fibLevelPrice`（`shape/fib.ts`）是档位线与锚点竖线的唯一价格公式；`fibAnchorGeometry` 在 `geometry()` 末尾追加连线、竖线、短虚线与 `selectionTexts`。
- `formatDrawingTime`（`geometry/impl/drawingTimeText.ts`）统一格式：日线以下补齐时分，日线及以上纯日期；轴标签与图元坐标文字共用。
