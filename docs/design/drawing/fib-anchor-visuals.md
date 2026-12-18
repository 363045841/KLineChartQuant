# 斐波那契锚点视觉

## 问题

斐波那契回撤、扩展与趋势扩展只产出「同 y 的水平档位线 + 档位读数 + 填充带」，用户看不出自己取了哪 2 个或 3 个点，0% / 100% 的范围没有视觉边界，锚点坐标要拖到轴标题才看得到。

对照 TradingView 的斐波那契工具，为三种水平 Fib 补充四项锚点视觉元素；档位线、读数、填充带与参数模型不变。

## 四项视觉元素

| 元素 | 形态 | 作用 |
| --- | --- | --- |
| 锚点连线 | 相邻锚点之间的虚线（回撤/扩展 1 段，趋势扩展 2 段） | 表达取点顺序与方向 |
| 0%~100% 竖线 | 每个锚点一条竖直引导线，纵向连接 0% 与 100% 两个档位 | 把锚点与它定义的档位对齐 |
| 短水平虚线 | 每个锚点一条虚线，向左右各延伸 12px，不横贯档位宽度 | 标出锚点所在的水平位置 |
| 锚点坐标文本 | 两行「日期 + 价格」，贴锚点右下 | 选中或创建预览时读到取点的具体坐标 |

锚点连线、竖线、短虚线与坐标文本统一走引导色 `DRAWING_GUIDE_COLOR`（`#787b86`），与档位调色板、方向色、校验色并列在 `foundation/tokens/drawingColors.ts`；连线按虚线绘制，不继承图元描边。

## 决策

### 1. 引导色收归 token

新增 `DRAWING_GUIDE_COLOR`，形状层直接引用 token，不再写颜色字面量。主题、对比度审计与后续调色都经由 `foundation/tokens` 一处生效。

### 2. 虚线只画短引线

命中测试把线段当作可点目标，命中半径 `LINE_HIT_RADIUS = 6`。若水平虚线横贯整个档位宽度，它会在档位线附近形成一条长距离热区，抢走相邻图元与档位线本身的点击，磁吸候选也会从每条线段收集。因此水平虚线只做 ±12px 的短引线（`FIB_ANCHOR_LEAD_HALF_LENGTH`）；竖线本身是纵向的，与水平档位线交叉面积小，按原样绘制。

### 3. 坐标文本走独立的选中态通道

常显会让同一张图出现 2~3 组日期与价格文字，与档位读数、轴标签重复。文字本身参与命中，未选中时不可见却保留热区会抢走空白处点击。

因此形状只在 `projection.selected || projection.preview` 时把坐标读数放进 `ShapeGeometry.selectionTexts`；`texts/segments/areas/outlines` 仍是唯一可交互本体，`HitTester` 只读这些通道，选中读数从类型上就不可能成为热区或标签目标。`shapeToPrimitives` 把 `selectionTexts` 一并转成绘制图元；`ShapeText` / `TextPrimitive` 不再携带 `selectionOnly` 字段，帧投影也不再做二次过滤。

### 4. 摆放与文字尺寸共用投影度量

`resolveAnchorCoordinateLayout` 统一决定锚点坐标文字落点：优先右下，避开左端上方的档位读数；右侧或下侧空间不足时翻到另一侧；文字仍超宽时把左边缘压到 0，超出部分由渲染侧裁剪。

文字宽度统一走 `DrawingProjection.measureText`（帧快照注入 `measureDrawingText`，有 Canvas 时按与渲染相同的字体串实测，无 DOM 时使用同一确定性估算）；`labelLayout.ts` 提供 `measureTextBlock` / `textBlockHeight` 与 `TEXT_LINE_HEIGHT_RATIO`，命中、绘制与形状布局共用同一份宽度和行距，字体串由 `geometry/impl/textMeasure.ts` 的 `drawingTextFont` 统一拼装。字号仍取 `DEFAULT_DRAWING_FONT_SIZE`（`foundation/tokens`）。

### 5. 帧快照统一渲染与命中的几何输入

`geometry/impl/drawingFrame.ts` 是锚点解析、轴选择、颜色解析与 `DrawingProjection` 构造的唯一实现：`ChartRenderer` 暴露当前帧的 `DrawingFrame`，命中路径经 `DrawingViewportPort.getDrawingFrame(paneId)` 拿到同一份快照，`frameProjection`、`HitTester` 与 `computeDrawingPriceRange` 不再各自解析锚点、接时间 formatter 或重建投影。锚点解析同时产出当前帧索引与数字时间戳，轴标签与 Fib 坐标文字共用 `resolvedAnchorTime`，不再各写一份时间源。

## 与对数坐标、extent 的关系

- **对数口径**：竖线端点与档位线都调用 `fibLevelPrice`：`params.logScale` 生效且轴为对数时走 `logarithmicLevelPrice`，否则走 `levelPrice`，因此与档位线始终重合。`params.logScale` 的轴门控由 `resolveShapeGeometry` 统一完成，形状只读已生效的参数。
- **趋势扩展**：三条竖线都取 C 口径的 0%~100% 档位价（0% = C 价，100% = `C + (B - A)` 或对应的等比口径）。A、B 两处竖线按各自锚点的 x 定位，不要求穿过 A/B 自身价格。
- **extent**：四项元素都落在锚点 x 包围盒内，不改变 `anchorExtent` 的结果，也不把档位线改成向右无界。
- **价格范围**：坐标文本与引导线不进入 `priceRange`，自动价格范围仍只由档位价与锚点价决定。
- **命中与磁吸**：连线、竖线与短虚线进入命中与磁吸候选；短虚线只增加 ±12px 范围。选中反馈仍由手柄与轴标注承担。

## 契约变更

| 契约 | 变更 |
| --- | --- |
| `DrawingFrame` | 新增帧快照契约：渲染帧与命中共享锚点解析、轴坐标、投影构造与时间/文字规则 |
| `ShapeGeometry` | 新增 `selectionTexts` 通道，仅装选中态与创建预览读数；命中几何只读 `texts/segments/areas/outlines` |
| `DrawingProjection` | 新增必填 `formatTime(timestamp): string`；`measureText` 改为必填，布局、命中与绘制共用 `measureDrawingText` |
| `DrawingViewportPort` | 新增 `getDrawingFrame(paneId)`，以一份帧快照取代命中侧自建投影；`ChartRenderer.getDisplayTimeFormatter` 保持私有 |
| `resolveAnchorCoordinateLayout` / `measureTextBlock` / `textBlockHeight` | 新增锚点坐标文字摆放与共享文字块度量 |
| `fibLevelPrice`（`shape/fib.ts`） | 档位线与锚点竖线共用同一份价格插值公式 |
| `fibAnchorGeometry`（`shape/fib.ts`） | 三个水平 Fib 在 `geometry()` 末尾追加连线、竖线、短虚线与 `selectionTexts` 坐标读数 |

`formatDrawingTime` 位于 `geometry/impl/drawingTimeText.ts`：日线以下补齐时分，日线及以上保留纯日期，`DrawingFrame.formatTime`、帧投影轴标签与图元坐标文字共用这一份规则。

## 验证

- `foundation/tokens/__tests__/drawingColors.test.ts`：引导色取值，不占用档位调色板、缺省描边与校验色。
- `geometry/__tests__/labelLayout.test.ts`：锚点坐标文字摆放的右下默认、贴右翻左、贴下翻上、超宽贴左边界、双向翻向与 `measureTextBlock` 度量。
- `geometry/__tests__/selectionTexts.test.ts`：未选中不产出坐标读数、选中与预览产出、`selectionTexts` 通道不参与命中。
- `geometry/__tests__/drawingFrame.test.ts`：索引/时间锚点解析、投影与轴标签共用 formatter、周期与文字度量。
- `shape/__tests__/fibGuides.test.ts`：回撤 1 段连线 + 2 竖线 + 2 短虚线、趋势扩展 2 段连线与 3 条竖线、摆动为零时竖线过滤、竖线端点跟随有效对数口径、坐标文字走 `formatTime` 且只在选中投影产出、按投影度量宽度翻向、对数轴连线端点等于 `yOf(anchor.price)`。
- `shape/__tests__/p0Tools.test.ts` / `render/__tests__/drawingDefinitions.test.ts`：按新增图元重算线段、画面图元与文字数量。
