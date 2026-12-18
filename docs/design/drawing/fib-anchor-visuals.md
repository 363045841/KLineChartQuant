# 斐波那契锚点视觉

## 问题

斐波那契回撤、扩展与趋势扩展只产出「同 y 的水平档位线 + 档位读数 + 填充带」，用户看不出自己取了哪 2 个或 3 个点，0% / 100% 的范围没有视觉边界，锚点坐标要拖到轴标题才看得到。

对照 TradingView 的斐波那契工具，为三种水平 Fib 补充四项锚点视觉元素；档位线、读数、填充带与参数模型不变。

## 四项视觉元素

| 元素 | 形态 | 作用 |
| --- | --- | --- |
| 锚点连线 | 相邻锚点之间的实线（回撤/扩展 1 段，趋势扩展 2 段） | 表达取点顺序与方向 |
| 0%~100% 竖线 | 每个锚点一条竖直引导线，纵向连接 0% 与 100% 两个档位 | 把锚点与它定义的档位对齐 |
| 短水平虚线 | 每个锚点一条虚线，向左右各延伸 12px，不横贯档位宽度 | 标出锚点所在的水平位置 |
| 锚点坐标文本 | 两行「日期 + 价格」，贴锚点右下 | 选中或创建预览时读到取点的具体坐标 |

锚点连线沿用图元描边；竖线、短虚线与坐标文本统一走引导色 `DRAWING_GUIDE_COLOR`（`#787b86`），与档位调色板、方向色、校验色并列在 `foundation/tokens/drawingColors.ts`。

## 决策

### 1. 引导色收归 token

新增 `DRAWING_GUIDE_COLOR`，形状层直接引用 token，不再写颜色字面量。主题、对比度审计与后续调色都经由 `foundation/tokens` 一处生效。

### 2. 虚线只画短引线

命中测试把线段当作可点目标，命中半径 `LINE_HIT_RADIUS = 6`。若水平虚线横贯整个档位宽度，它会在档位线附近形成一条长距离热区，抢走相邻图元与档位线本身的点击，磁吸候选也会从每条线段收集。因此水平虚线只做 ±12px 的短引线（`FIB_ANCHOR_LEAD_HALF_LENGTH`）；竖线本身是纵向的，与水平档位线交叉面积小，按原样绘制。

### 3. 坐标文本只在选中态与创建预览显示

常显会让同一张图出现 2~3 组日期与价格文字，与档位读数、轴标签重复。文字本身参与命中，未选中时不可见却保留热区会抢走空白处点击。

因此 `ShapeText` / `TextPrimitive` 新增可选 `selectionOnly`：未选中且非预览时帧投影把它过滤掉（`resolveStyledPrimitives` 内与手柄点同一处）；命中与标签目标都跳过它（`hitTestableTexts`），选中态也不把它当拖拽目标。创建预览例外，与手柄的预览例外同源。

### 4. 摆放与文字尺寸归 `labelLayout.ts`

`resolveAnchorCoordinateLayout` 统一决定锚点坐标文字落点：优先右下，避开左端上方的档位读数；右侧或下侧空间不足时翻到另一侧；文字仍超宽时把左边缘压到 0，超出部分由渲染侧裁剪。

文字块尺寸由 `estimateTextBlock` / `textBlockHeight` 与 `TEXT_LINE_HEIGHT_RATIO` 在 `labelLayout.ts` 统一给出；形状层不用字体度量，命中侧宽度优先 Canvas 实测、高度走共享行距，绘制侧行距读同一常量。字号仍取 `DEFAULT_DRAWING_FONT_SIZE`（`foundation/tokens`）。

## 与对数坐标、extent 的关系

- **对数口径**：竖线端点与档位线复用同一份 `priceAt`：`params.logScale` 生效且轴为对数时走 `logarithmicLevelPrice`，否则走 `levelPrice`，因此与档位线始终重合。`params.logScale` 的轴门控由 `resolveShapeGeometry` 统一完成，形状只读已生效的参数。
- **趋势扩展**：三条竖线都取 C 口径的 0%~100% 档位价（0% = C 价，100% = `C + (B - A)` 或对应的等比口径）。A、B 两处竖线按各自锚点的 x 定位，不要求穿过 A/B 自身价格。
- **extent**：四项元素都落在锚点 x 包围盒内，不改变 `anchorExtent` 的结果，也不把档位线改成向右无界。
- **价格范围**：坐标文本与引导线不进入 `priceRange`，自动价格范围仍只由档位价与锚点价决定。
- **命中与磁吸**：连线、竖线与短虚线进入命中与磁吸候选；短虚线只增加 ±12px 范围。选中反馈仍由手柄与轴标注承担。

## 契约变更

| 契约 | 变更 |
| --- | --- |
| `ShapeText` | 新增 `selectionOnly?: boolean`，声明只在选中态与创建预览中显示 |
| `TextPrimitive` | 同步携带 `selectionOnly`，帧投影据此过滤；`shape/paint.ts` 透传 |
| `DrawingProjection` | 新增必填 `formatTime(timestamp): string`，与时间轴标签共用显示时区 formatter 与日期/含时分规则 |
| `DrawingViewportPort` | 新增 `getDisplayTimeFormatter()`，命中侧复用渲染器同一实例；`ChartRenderer.getDisplayTimeFormatter` 对外可见 |
| `resolveAnchorCoordinateLayout` / `estimateTextBlock` / `textBlockHeight` | 新增锚点坐标文字摆放与共享文字尺寸度量 |
| `fibAnchorGeometry`（`shape/fib.ts`） | 三个水平 Fib 在 `geometry()` 末尾追加连线、竖线、短虚线与 `selectionOnly` 坐标文字 |

`formatDrawingTime` 位于 `geometry/impl/drawingTimeText.ts`：日线以下补齐时分，日线及以上保留纯日期，帧投影的时间轴标签与图元坐标文字共用一份规则。

## 验证

- `foundation/tokens/__tests__/drawingColors.test.ts`：引导色取值，不占用档位调色板、缺省描边与校验色。
- `geometry/__tests__/labelLayout.test.ts`：锚点坐标文字摆放的右下默认、贴右翻左、贴下翻上、超宽贴左边界与双向翻向。
- `geometry/__tests__/selectionOnlyText.test.ts`：未选中过滤、选中保留、预览保留，以及命中跳过。
- `shape/__tests__/fibGuides.test.ts`：回撤 1 段连线 + 2 竖线 + 2 短虚线、趋势扩展 2 段连线与 3 条竖线、摆动为零时竖线过滤、竖线端点跟随有效对数口径、坐标文字走 `formatTime` 且标记 `selectionOnly`、对数轴连线端点等于 `yOf(anchor.price)`。
- `shape/__tests__/p0Tools.test.ts` / `render/__tests__/drawingDefinitions.test.ts`：按新增图元重算线段、画面图元与文字数量。
