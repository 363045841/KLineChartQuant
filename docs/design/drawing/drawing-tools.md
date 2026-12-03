# 绘图工具扩展设计

## 目的

绘图工具 ID 与图元种类（`DrawingKind`）同名，工具表、工具栏、预览与 Agent 不再各自维护映射；曲线类图元的屏幕轮廓由同一份几何同时服务绘制与命中，避免「画出来」与「点得中」出现两套坐标。

## 工具 ID 与种类同源

- `DrawingToolId = DrawingKind | 'cursor' | 'box-select'`，只在 `interaction/types.ts` 声明。
- `cursor` / `box-select` 是交互模式：没有图元种类、没有锚点，`isDrawingToolId` 对它们返回 `false`。
- `DrawingTool` 常量表、`getDrawingKind` 映射与 `getAnchorCountForTool` 包装已删除；锚点数直接取 `getDrawingInputAnchorCount(kind)`。
- `h-line` / `h-ray` / `v-line` / `crosshair-line` 别名已删除；公开 API 使用种类字符串（破坏性变更，0.x alpha 内完成）。
- 新增一种图元只需：改 `DrawingKind` 联合 → 在 `shape/builtins.ts` 实现一个 `DrawingType` → 在 `shape/registry.ts` 注册 → 补 Vue 设置 JSON 与工具栏图标。

## 形状模型

- 每个 kind 一个 `DrawingType` 类：`anchorSchema`（输入数量 + 每个持久锚点的 `role/free/storage`）、`geometry`、`labelTargets`、`lineHandles`、`dragFollowers`、`constrain` 与 `materialize` 都在类内。
- `free` 是锚点拖拽的硬约束：`x` 只允许改时间，`y` 只允许改价格；`storage` 决定持久锚点是 point / horizontal / vertical。
- `geometry` 产出 `ShapeGeometry`（线段 / 填充 / 轮廓 / 箭头 / 文字 / 自定义手柄 / 价格范围），`shape/paint.ts` 是唯一的 primitive 适配器。
- 锚点手柄由 `handles/impl/layout.ts` 统一生成；形状可以用 `geometry.handles` 覆盖位置（回归通道把端点放到拟合线上）。帧投影与 `HitTester` 共用同一份结果。
- 删除了 `geometry/impl/lines.ts`、`fillRegions.ts`、`render/impl/definitions/*` 与按 kind 的命中分支。

## 几何与命中同源

- `geometry/impl/outline.ts` 是圆、椭圆、圆弧、二次贝塞尔、旋转矩形与三角形的唯一屏幕轮廓来源。
- `DrawingType.geometry` 把轮廓转成 `ShapeGeometry`，再由 `shape/paint.ts` 转成 `area`（填充）与 `polyline`（描边）原语；`HitTester` 消费同一份几何做边距与内部命中。
- 文字统一走 `labels.inside`：闭合形状由 `area` 承载 `labelTarget`，开放形状（圆弧/曲线）由 `polyline` 承载；`polyline` 与 `area` 共用包围盒文字布局。
- 新增 `polyline` 原语：`line` 只表达两点线段，`area` 只填充；开放/闭合路径需要一条连续描边，避免曲线被拆成几十条独立线段。
- 采样密度按屏幕周长换算（约 3px 一段，24–256 段），缩放时保持平滑；退化轮廓返回空数组/null，不产生原语。

## 已支持的工具

| 种类 | 锚点 | 几何 |
|---|---|---|
| `trendangle` | 2 | 两点射线 + 起点角度读数 |
| `triangle` | 3 | 三点闭合多边形 |
| `ellipse` | 2 | 外接框对角点确定椭圆 |
| `circle` | 2 | 圆心 + 圆周点，屏幕正圆（半径随投影缩放） |
| `arc` | 3 | 弦两端点 + 拱顶；拱顶时间固定为弦中点，价格决定拱高 |
| `curve` | 3 | 起点、终点、控制点的二次贝塞尔 |
| `rotatedrect` | 3 | 基线两点 + 宽度点确定旋转矩形 |
| `label` | 1 | 文本；文字来自脚本 `text` 或用户标签 `labels.inside` |
| `extended-line` | 2 | 两点延长线（此前只有定义，没有工具入口） |

`label` 创建时写入默认标签「文本」（Agent 与程序化创建同样适用），`input.labels.inside` 显式给出时以显式值为准；这样放置后立即可见、可双击打开设置。`fib-retracement`、`rectangle`、`arrow` 继续沿用既有几何。命中检测必须与渲染几何保持一致，新增曲线类图元不得在 `HitTester` 内另写采样。

`regression-channel` 是锚点约束的样板：两个锚点只框时间范围（`free: 'x'`），拟合与手柄都按数据计算，手柄落在中线端点，自动价格范围取拟合带（`mid ± 2σ`），原始锚点价格不参与。
