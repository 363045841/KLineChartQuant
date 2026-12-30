# 绘图工具与形状模型

本文规定绘图工具 ID、形状能力声明、工具栏、几何与命中同源以及当前形状族；不逐项复述所有形状的参数默认值。

## 工具 ID 与形状注册

- `DrawingToolId = DrawingKind | 'cursor' | 'box-select'`，只在 `interaction/types.ts` 声明；交互模式没有图元种类与锚点，`isDrawingToolId` 对它们返回 `false`。
- 每个 `DrawingKind` 对应一个 `DrawingType` 实现，并在 `shape/registry.ts` 的 `BUILTIN_DRAWING_TYPES` 注册；注册顺序即工具栏与 Agent 枚举顺序。形状定义是工具能力的唯一来源，工具栏、设置面板、Agent、命中、预览与输入锚点都从声明派生。
- 新增图元只需扩展 `DrawingKind`、实现一个 `DrawingType`、在 `shape/registry.ts` 注册、在 Vue 图标表补 kind→图标映射；分组、标题、样式字段、锚点、参数与 Agent schema 均由形状声明派生。
- 形状能力包括：`anchorSpec()`（`inputs` 点击槽位、`slots` 持久槽位、`materialize`）、`params` 类型化 codec、`styleSpec()`、`labelTargetSpecs(params)`、`settings()`、`geometry(drawing, projection)`、`extent()`、`axisLabels`、`placement: click | drag`、`fillHit`、`clampAnchorToDataEnd` / `clampBodyToDataEnd`、可选 `dragFollowers` / `lineHandles` / `constrain` / `constrainAnchorDrag` / `dataQuery` / `defaultText` / `presets`。

## 锚点、参数与样式

- `AnchorSlot.sharedWith` 声明共享坐标；`shape/sharedAnchors.ts` 的 `syncSharedAnchors` 在物化、导入归一化、设置锚点 patch 与拖拽/手柄四条上游边界同步共享坐标，拖从属槽位时反向写回源槽位。矩形、平滑顶底、不相交通道与平行通道的四角/成对端点用 `sharedWith` 共享；不相交通道的价格镜像与平行通道的偏移跟随由 `dragFollowers` 负责。详见 [绘图锚点契约](./drawing-anchors.md)。
- `placement: 'drag'` 仅允许恰好两个输入锚点，`DrawingTypeRegistry.register` 在注册期抛错；点击放置的形状按 `anchorSpec().inputs.length` 累积锚点，无 `1 | 2 | 3` 硬编码分支。
- `params` 是每个 kind 的类型化 codec：`defaults / parse / parseInput / migrate / fields` 同源；字段类型覆盖 `number / boolean / lineStyle / color / text / select / period / levelList`。非法输入在写入边界抛错，几何不静默回退。
- `geometry(drawing, projection)` 只接收单轴投影 `DrawingProjection`（`xOf(index)`、`yOf(price)`、绘图区尺寸、`formatTime`、`measureText`、轴对数状态与数据注入），不读取视口全局状态、不伪造锚点。
- `styleSpec()` 从 `DRAWING_STYLE_FIELDS` 按形状能力选择字段并派生默认样式；没有 `filled` 等平行布尔声明。所有样式在归一化边界补齐。
- `geometry` 产出 `ShapeGeometry`：线段、区域、轮廓、文字、选中态读数 `selectionTexts`、自定义手柄、价格范围与控件区域；`shape/paint.ts` 是唯一 primitive 适配器。
- 形状级 `extent()` 声明逻辑索引轴上的水平可见范围（`null` 表示该侧无界），帧投影据此在计算几何前裁掉视口外图元（详见 [按可见区间裁剪](./drawing-range-culling.md)）。

## 几何与命中同源

- `geometry/impl/outline.ts` 是圆、椭圆、圆弧、四分之一椭圆、二次贝塞尔与旋转矩形的唯一屏幕轮廓来源；采样密度按屏幕周长换算（约 3px 一段，24–256 段），缩放保持平滑，退化轮廓返回空数组/null。
- `DrawingType.geometry` 把轮廓/线段/填充转为 `ShapeGeometry`，再由 `shape/paint.ts` 转成 `area / polyline / line / arrow / text` primitive；`HitTester` 消费同一份几何做填充、边距、轮廓与矩形边界文字命中。
- 正文文字来自 `DrawingText`（文本工具、Box 文字，设置面板与 Agent 同源）；几何命名标签通过 `labelTarget` 附着在 area/polyline/line 上由 `labels` 承载（见[绘图标签](./drawing-labels.md)）。逐元素样式由几何元素自行声明，选中态不改写描边（保留江恩档位色与谐波校验色等）。
- 锚点手柄由 `handles/impl/layout.ts` 统一生成；形状可用 `geometry.handles` 覆盖位置（回归通道手柄落在拟合中线端点）。帧投影与 `HitTester` 共用同一份结果。

## 图标与工具栏

- 全部绘图工具使用 `packages/core/src/foundation/icons` 的自绘 SVG 规格：24×24、2px 描边、`currentColor`；只含描边路径、`dashedPaths` 与端点圆，不引入图标库。Vue 侧 kind→图标表位于 `packages/vue/src/components/toolbar/icons/drawingToolIcons.ts`，工具栏与移动菜单共享该表。
- 工具栏目录 `DRAWING_TOOLBAR_CATALOG` 唯一声明一级大类与 section：线条（线条、通道、箭头、叉线）、斐波那契与江恩、形态（基础形态、艾略特、谐波）、测量、形状（几何形状）、标注、价格行为、几何、标记（stamps）。`DrawingType.group` 指向 section，空 section / 空组不渲染；Vue 只提供标题与图标绑定。
- 当前工具只有 kernel 的 `drawingTool` 一份；每个大类只记录离开该组时的上次 active 作为非当前组主按钮历史，主工具解析顺序为 active → 历史 → 组内首个工具，菜单勾选、主按钮图标与点击共用该结果。展开菜单状态集中于一个会话对象，关闭时整体清空；菜单选择携带 section 级 id。

## 多锚点与预览

- `AnchorCollector` 按 `anchorSpec().inputs.length` 累积，达到数量后一次创建；`placement: 'drag'` 工具按下记起点，移动仅显示放置预览，抬起位移超过 4px 才创建，纯点击取消。
- 锚点数少于持久槽位时由 `resolveShapeGeometry` 只把已落锚点按顺序连成折线；锚点齐了才交给形状 `geometry()`。帧投影、命中、价格范围与预览共用该入口。
- Agent 工具 schema 的锚点上限、各轴契约与标签目标由形状注册表及 `drawingInputAxes` 派生，新增工具不改 Agent 工具层。

## 当前工具族

完整清单以 `BUILTIN_DRAWING_TYPES` 与 `DrawingKind` 联合为准；当前族包括：

- 线条与通道：`trend-line`、`ray`、`extended-line`、`horizontal-line`、`horizontal-ray`、`vertical-line`、`cross-line`、`info-line`、`trendangle`、`arrow`、`parallel-channel`、`regression-channel`、`flat-line`、`disjoint-channel`、`pitchfork` / `schiff-pitchfork` / `modified-schiff-pitchfork` / `inside-pitchfork`。
- 标注与价格行为/标记：`label`、`note`、`callout`、`comment`、`price-note`、`price-label`、`signpost`、`fair-value-gap`、`order-block`、`liquidity`、`arrow-mark-up`、`arrow-mark-down`、`flag-mark`、`icon-stamp`。
- 测量与数据型：`date-price-range`、`position`、`magnifier`、`fixed-range-vp`、`anchored-vwap`。
- 斐波那契与江恩：`fib-retracement`、`fib-extension`、`fib-extension-trend`、`fib-fan`、`fib-time-zones`、`fib-channel`、`fib-speed-fan`、`trend-fib-time`、`fib-circles`、`fib-arcs`、`fib-wedge`、`fib-spiral`、`gann-box`、`gann-fan`、`gann-square`。
- 几何、形态与谐波：`rectangle`、`triangle`、`ellipse`、`circle`、`arc`、`curve`、`rotatedrect`、`dedekind`、`sonic`、`supersonic`、`golden-sonic`、`golden-supersonic`、`elliott-impulse`（6 点）、`elliott-correction`（4 点）、`xabcd` / `abcd`、`head-shoulders`（7 点）、`gartley` 族（`gartley` / `bat` / `butterfly` / `crab` / `shark` / `cypher`，各 5 点）。

测量/多空计划/Fib 档位与公式见 [测量、多空计划与 Fib 扩展](./drawing-measure-position.md)；对数 Fib 见 [Fib 档位的对数价格选项](./fib-log-scale.md)；Fib 锚点视觉见 [斐波那契锚点视觉](./fib-anchor-visuals.md)；江恩/形态语义见 [江恩与形态](./drawing-gann-and-patterns.md)；放大镜见 [放大镜](./magnifier.md)；固定区间成交量分布见 [固定区间成交量分布](./fixed-range-volume-profile.md)。
