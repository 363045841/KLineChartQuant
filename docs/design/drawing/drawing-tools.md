# 绘图工具扩展设计

## 目的

绘图工具 ID 与图元种类（`DrawingKind`）同名，形状定义是工具能力的唯一来源；工具栏、设置面板、命中、预览与 Agent 不再各自维护按 kind 的映射或开关。

## 工具 ID 与种类同源

- `DrawingToolId = DrawingKind | 'cursor' | 'box-select'`，只在 `interaction/types.ts` 声明。
- `cursor` / `box-select` 是交互模式：没有图元种类、没有锚点，`isDrawingToolId` 对它们返回 `false`。
- 输入锚点数取 `DrawingType.anchorSpec().inputs.length`，交互层按这个长度累积，不再有 `1 | 2 | 3` 的分支。
- 新增一种图元只需：改 `DrawingKind` 联合 → 实现一个 `DrawingType` → 在 `shape/registry.ts` 注册 → 在 Vue 补一个 kind→图标的展示映射。分组、标题、样式字段、Agent 契约全部由形状声明派生。

## 图标

- 全部绘图工具统一使用自绘 SVG 规格，不再依赖图标库；规格为 24×24、2px 描边、`currentColor`。工具栏不再维护一级大类图标。
- 自绘图标只接受描边 path、语义虚线与端点圆：path 无填充、无箭头；回归中轨这类与图元线型一致的虚线用 `dashedPaths` 声明；端点圆只做锚点/中心标记，`fill: currentColor`。回归趋势图标不画端点圆，平滑顶底的斜边与水平边都画端点圆。头肩图标只有三峰轮廓，不加颈线。圆弧与曲线改用 Vela 的自绘笔画（半圆弧 + 弦线、二次贝塞尔），不再沿用 Tabler 空心控制点；不相交通道改为 Vela 的两条独立斜线，不再用 Tabler 叉号。
- 图标表集中在 `packages/vue/src/components/toolbar/icons/drawingToolIcons.ts`；新增 kind 时补一条工具图标，工具栏只消费这张表。
- 江恩箱、江恩方与江恩扇的自绘几何包络统一为 16×16 正方形；扇没有外框，按射线端点求包络。

## 工具栏分组

`model/impl/drawingToolbar.ts` 是唯一布局：`DrawingType.group` 声明 section，section → 一级大类的映射只在 core 维护，工具顺序沿用注册表；Vue 只提供大类标题与 section 标题，大类主按钮的图标、菜单勾选与点击激活都由组的主工具投影派生。

- 线条：线条、通道
- 斐波那契与江恩：斐波那契、江恩
- 形态：基础形态、艾略特、谐波
- 测量：测量
- 形状：几何形状、标注

### 主工具投影

- 当前工具只有一份：core 的 `drawingTool` 经 `drawingToolId` 进入左栏。组件不再保留 `selectedToolId`，也不把选择写回本地。
- 每个大类记住上一次 active 的工具；只在 active 离开该大类时写入，作为非活动组主按钮的历史，优先级永远低于 active。
- 组的主工具 = active 属于该组时用 active；否则用历史；历史缺失时回落到组内首个工具。图标、展开菜单勾选与主按钮点击共用这个结果。
- 展开菜单的开关、目标组、触发器与锚点收在一个状态对象里；关闭时整体清空。菜单选择事件带 section 级分组 id，左栏据此还原一级组，不依赖打开时的组快照。

## 形状模型

- `anchorSpec()` 同时声明 `inputs`（用户点击槽位）、`slots`（持久锚点槽位）与 `materialize`（补齐规则）。矩形是 `2 / 4`，形态是 `5 / 5`，江恩是 `2 / 2`。
- `AnchorSlot.sharedWith` 声明共享坐标：从属槽位不拥有某个轴，跟随同一 spec 内另一个 role。`shape/sharedAnchors.ts` 的 `syncSharedAnchors` 在物化、导入归一化、锚点拖拽与线段手柄四个上游边界执行；拖从属槽位时反向写回源槽位，形状本身不复制坐标。
- 矩形、平滑顶底、不相交通道与平行通道的四角/成对端点用 `sharedWith` 共享 time（矩形还共享 price），不再靠 `dragFollowers` 维持时间对齐；不相交通道的价格镜像、平行通道的价格偏移仍由 follower 负责。
- `params` 是每个 kind 的类型化 codec：默认值、严格解析与可编辑字段同源。非法参数在写入时抛错，几何不在读取路径上静默兜底。
- `geometry(drawing, projection)` 只拿单轴投影（`xOf(index)` / `yOf(price)`），不再读取视口全局状态，也不伪造锚点。
- `styleSpec()` 声明默认样式与用户可编辑字段；`filled` 这类平行布尔不再存在。
- `geometry` 产出 `ShapeGeometry`：线段、填充区域、轮廓、箭头、文字、自定义手柄与价格范围；`shape/paint.ts` 是唯一的 primitive 适配器。
- 填充是否参与命中由 `DrawingType.fillHit` 统一声明：本体、背景或选中后可拖；命中层按 body / background 两级排序，详见 `drawing-hit-surfaces.md`。
- 锚点手柄由 `handles/impl/layout.ts` 统一生成；形状可以用 `geometry.handles` 覆盖位置（回归通道把端点放到拟合线上）。帧投影与 `HitTester` 共用同一份结果。

## 几何与命中同源

- `geometry/impl/outline.ts` 是圆、椭圆、圆弧、四分之一椭圆、二次贝塞尔与旋转矩形的唯一屏幕轮廓来源。
- `DrawingType.geometry` 把轮廓转成 `ShapeGeometry`，再由 `shape/paint.ts` 转成 `area`（填充）与 `polyline`（描边）原语；`HitTester` 消费同一份几何做边距与内部命中。
- 文字统一走 `labels.inside`：闭合形状由 `area` 承载 `labelTarget`，开放形状（圆弧/曲线）由 `polyline` 承载；`polyline` 与 `area` 共用包围盒文字布局。
- 采样密度按屏幕周长换算（约 3px 一段，24–256 段），缩放时保持平滑；退化轮廓返回空数组/null，不产生原语。
- 逐元素样式（`stroke` / `textColor` 等）由几何元素自己声明；选中态不再统一改写描边，否则会抹掉江恩档位色与谐波校验色。

## 多锚点工具

- 输入超过 3 个锚点的工具与既有工具走同一条路径：`AnchorCollector` 按 `anchorSpec().inputs.length` 累积，达到数量后一次创建。
- 预览与不完整图元共用一条规则：锚点数少于持久槽位时，形状几何入口 `resolveShapeGeometry` 只把已落锚点按顺序连成折线；锚点齐了才交给形状的 `geometry`。帧投影、命中与价格范围都走这个入口，预览层与形状都不再各自写部分几何。
- Agent 工具 schema 的锚点上限从形状注册表派生，新增多锚点工具不需要改工具层。

## P0：测量与目标位

- `date-price-range`：2 锚点持久测量框，显示价格差、百分比、K 线数与自然时长；`showPrice` / `showDate` 是布尔参数。临时按住拖拽的标尺属于会话工具，不在本工具内伪装。
- `position`：2 次点击 `entry → target`，stop 由 1:2 R:R 在价格空间派生并与 target 共边；锚点、拖拽与读数契约见 [测量、多空计划与 Fib 扩展](./drawing-measure-position.md)。
- `fib-extension`：2 锚点，按 `A + ratio × (B - A)` 投影（勾选「基于对数价格」后按 `A × (B/A)^ratio`），档位线覆盖两个锚点的时间范围。
- `fib-extension-trend`：3 锚点，按 `C + ratio × (B - A)` 投影（勾选后按 `C × (B/A)^ratio`），档位线覆盖 A/B/C 的时间范围。

三个水平 Fib 工具各有 `params.logScale`（「基于对数价格」，默认关）：勾选后中间档位按等比插值，0% / 100% 仍落在摆动两端；关闭时按价格差。该选项仅在对数轴下生效，非对数轴会让设置项失效并按价格差计算；江恩工具没有这个开关，始终按价格差。取舍见 [Fib 档位的对数价格选项](./fib-log-scale.md)。

Fib 档位与江恩共用 `shape/levels.ts` 的 level codec，档位价格、屏幕 Y 与锚点 x 范围共用 `shape/levelGeometry.ts`；旧 `params.levels: number[]` 在文档 hydration 时一次性迁移为 level 对象。Fib 的 ratio 是标签身份，设置面板中比例只读，只开放颜色/启用/标签。三个 Fib 工具的默认档位从同一张比例→颜色表取色（0 / 0.236 / 0.382 / 0.5 / 0.618 / 0.786 / 1 / 1.272 / 1.618 / 2.618）；旧 `number[]` 迁移也按比例取色，未知比例才回落到调色板。

Fib 档位读数统一为 `比例小数 (价格)`，三个工具共用同一格式，不使用百分比；文字贴在线左端起点的上方。相邻启用档位之间按 ratio 升序生成填充带：横向与档位线同宽，颜色取较高 ratio 档位的颜色，透明度使用 `FIB_FILL_OPACITY`（0.06，与 Vela 对齐）；回撤、二点扩展与趋势扩展都填充。

三个工具另外绘制锚点视觉：相邻锚点连成折线，每个锚点一条 0%~100% 竖直引导线（端点走与档位线同一份价格口径）与一条 ±12px 短水平虚线，选中态或创建预览在锚点右下显示「日期 + 价格」读数；颜色与摆放口径见 [斐波那契锚点视觉](./fib-anchor-visuals.md)。

`params` 现在支持 `number` / `boolean` / `levelList` 三种字段，设置面板统一渲染；Agent 的 `drawings_write` 直接透传同一领域 patch，由领域边界统一解析参数、拒绝未知键并按解析后的参数校验标签。

## 已支持的工具

| 种类 | 锚点 | 几何 |
|---|---|---|
| `date-price-range` | 2 | 方向填充框 + 价格差/百分比 + K 线数/自然时长 |
| `position` | 2 | 风险/收益区域 + entry/stop/target 线 + R:R/百分比/数量（stop 由 1:2 派生） |
| `fib-extension` | 2 | 二点扩展档位，线覆盖两锚点时间范围 |
| `fib-extension-trend` | 3 | C 起算的趋势扩展档位，线覆盖 A/B/C 时间范围 |
| `gann-box` | 2 | 价格/时间双向档位网格 + 两条对角线 + 框内命中 |
| `gann-fan` | 2 | 9 条按价格差缩放的射线，向右无限延伸 |
| `gann-square` | 2 | 网格 + 5 条角度扇 + 4 条同心四分之一椭圆 |
| `elliott-impulse` | 6 | 折线 + 0–5 顶点标签（5 浪） |
| `elliott-correction` | 4 | 折线 + 0、A–C 顶点标签（3 浪） |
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
| `label` | 1 | 文本；内容来自唯一字段 `DrawingText`（`text`），设置面板与 Agent 同源 |
| `extended-line` | 2 | 两点延长线 |

江恩的时间分割按 bar 序号（屏幕等距 x 轴）插值，而不是按时间戳插值；跳空与休市不会让档位线与屏幕位置错位。江恩扇的角度由第二锚点的价格差决定，属于屏幕空间角度，缩放时随坐标轴变化。

`regression-channel` 是锚点约束的样板：两个锚点只框时间范围（`free: 'x'`），拟合与手柄都按数据计算，手柄落在中线端点，自动价格范围取拟合带（`mid ± 2σ`），原始锚点价格不参与。
