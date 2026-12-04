# 绘图工具扩展设计

## 目的

绘图工具 ID 与图元种类（`DrawingKind`）同名，形状定义是工具能力的唯一来源；工具栏、设置面板、命中、预览与 Agent 不再各自维护按 kind 的映射或开关。

## 工具 ID 与种类同源

- `DrawingToolId = DrawingKind | 'cursor' | 'box-select'`，只在 `interaction/types.ts` 声明。
- `cursor` / `box-select` 是交互模式：没有图元种类、没有锚点，`isDrawingToolId` 对它们返回 `false`。
- 输入锚点数取 `DrawingType.anchorSpec().inputs.length`，交互层按这个长度累积，不再有 `1 | 2 | 3` 的分支。
- 新增一种图元只需：改 `DrawingKind` 联合 → 实现一个 `DrawingType` → 在 `shape/registry.ts` 注册 → 在 Vue 补一个 kind→图标的展示映射。分组、标题、样式字段、Agent 契约全部由形状声明派生。

## 图标

- 旧工具沿用既有 tabler 图标；新增工具与江恩/形态分组使用自绘 SVG path，规格为 24×24、2px 描边、`currentColor`。
- 自绘图标只接受 `readonly string[]` 的 path 数据：无填充、无圆点、无虚线、无箭头；渲染器也不提供这些能力。头肩图标只有三峰轮廓，不加颈线。
- 图标表集中在 `packages/vue/src/components/toolbar/icons/drawingToolIcons.ts`；新增 kind 时补一条工具图标和（如有）分组图标，工具栏只消费这张表。

## 形状模型

- `DrawingType.anchorSpec()` 同时声明 `inputs`（用户点击槽位）、`slots`（持久锚点槽位）与 `materialize`（补齐规则）。矩形是 `2 / 4`，形态是 `5 / 5`，江恩是 `2 / 2`。
- `params` 是每个 kind 的类型化 codec：默认值、严格解析与可编辑字段同源。非法参数在写入时抛错，几何不在读取路径上静默兜底。
- `geometry(drawing, projection)` 只拿单轴投影（`xOf(index)` / `yOf(price)`），不再读取视口全局状态，也不伪造锚点。
- `styleSpec()` 声明默认样式与用户可编辑字段；`filled` 这类平行布尔不再存在。
- `geometry` 产出 `ShapeGeometry`：线段、区域（`role: 'fill' | 'hit'`）、轮廓、箭头、文字、自定义手柄与价格范围；`shape/paint.ts` 是唯一的 primitive 适配器。
- 区域角色让「可见填充」与「仅命中区域」共用同一份几何：江恩箱的内部抓取是 `role: 'hit'`，渲染端直接跳过。
- 锚点手柄由 `handles/impl/layout.ts` 统一生成；形状可以用 `geometry.handles` 覆盖位置（回归通道把端点放到拟合线上）。帧投影与 `HitTester` 共用同一份结果。

## 几何与命中同源

- `geometry/impl/outline.ts` 是圆、椭圆、圆弧、四分之一椭圆、二次贝塞尔与旋转矩形的唯一屏幕轮廓来源。
- `DrawingType.geometry` 把轮廓转成 `ShapeGeometry`，再由 `shape/paint.ts` 转成 `area`（填充）与 `polyline`（描边）原语；`HitTester` 消费同一份几何做边距与内部命中。
- 文字统一走 `labels.inside`：闭合形状由 `area` 承载 `labelTarget`，开放形状（圆弧/曲线）由 `polyline` 承载；`polyline` 与 `area` 共用包围盒文字布局。
- 采样密度按屏幕周长换算（约 3px 一段，24–256 段），缩放时保持平滑；退化轮廓返回空数组/null，不产生原语。
- 逐元素样式（`stroke` / `textColor` 等）由几何元素自己声明；选中态不再统一改写描边，否则会抹掉江恩档位色与谐波校验色。

## 多锚点工具

- 输入超过 3 个锚点的工具与既有工具走同一条路径：`AnchorCollector` 按 `anchorSpec().inputs.length` 累积，达到数量后一次创建。
- 预览不再按单/双/三锚点分支，也不借用 `trend-line` 伪装：预览把「已落锚点 + 当前指针」按输入槽位截断后交给形状，形状能画多少就画多少。
- Agent 工具 schema 的锚点上限从形状注册表派生，新增多锚点工具不需要改工具层。

## 已支持的工具

| 种类 | 锚点 | 几何 |
|---|---|---|
| `gann-box` | 2 | 价格/时间双向档位网格 + 两条对角线 + 框内命中 |
| `gann-fan` | 2 | 9 条按价格差缩放的射线，向右无限延伸 |
| `gann-square` | 2 | 网格 + 5 条角度扇 + 4 条同心四分之一椭圆 |
| `elliott-impulse` | 5 | 折线 + 1–5 顶点标签 |
| `elliott-correction` | 3 | 折线 + A–C 顶点标签 |
| `xabcd` / `abcd` | 5 / 4 | 折线 + 腿比例，`xabcd` 额外填充两块三角 |
| `head-shoulders` | 7 | 折线 + LS/H/RS 标签 + 裁到首尾腿的虚线颈线 |
| `gartley` / `bat` / `butterfly` / `crab` / `shark` / `cypher` | 5 | XABCD + 谐波比例区间校验与名称徽标 |
| `trendangle` | 2 | 两点射线 + 起点角度读数 |
| `triangle` | 3 | 三点闭合多边形 |
| `ellipse` | 2 | 外接框对角点确定椭圆 |
| `circle` | 2 | 圆心 + 圆周点，屏幕正圆（半径随投影缩放） |
| `arc` | 3 | 弦两端点 + 拱顶；拱顶时间固定为弦中点，价格决定拱高 |
| `curve` | 3 | 起点、终点、控制点的二次贝塞尔 |
| `rotatedrect` | 3 | 基线两点 + 宽度点确定旋转矩形 |
| `label` | 1 | 文本；文字来自脚本 `text` 或用户标签 `labels.inside` |
| `extended-line` | 2 | 两点延长线 |

江恩的时间分割按 bar 序号（屏幕等距 x 轴）插值，而不是按时间戳插值；跳空与休市不会让档位线与屏幕位置错位。江恩扇的角度由第二锚点的价格差决定，属于屏幕空间角度，缩放时随坐标轴变化。

`regression-channel` 是锚点约束的样板：两个锚点只框时间范围（`free: 'x'`），拟合与手柄都按数据计算，手柄落在中线端点，自动价格范围取拟合带（`mid ± 2σ`），原始锚点价格不参与。
