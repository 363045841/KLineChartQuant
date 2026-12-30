# 图元填充的命中面

本文规定多边形填充在图元命中中的类别、两级排序与指针策略；不覆盖各形状几何细节。

## 契约

```ts
export type DrawingFillHit = 'body' | 'background' | 'background-drag'
```

- `DrawingType.fillHit` 声明填充类别，基类默认 `body`。
- `body`：填充就是图元本体，指针落在其中即命中。
- `background`：纯背景，指针按下穿透给图表平移；悬停不命中；仅在所有本体都未命中时作为背景返回。
- `background-drag`：背景，但图元被选中后填充升格为本体，可从填充拖动。
- 判定只有 `shape/base.ts` 的 `resolveFillHit(mode, selected)`，输出 `body | background`；`background-drag` 不外泄到消费方。`ShapeArea` 不再带 `role`；`HitResult.isBackground` 向指针策略传递背景标记。

## 当前归属

| `fillHit` | 图元 |
| --- | --- |
| `body`（默认） | 文本/标注/印章/箭头标记/价格行为区（FVG、订单块、流动性）、放大镜、固定区间成交量分布、江恩族、扩展 Fibonacci 工具等未覆盖默认值的形状 |
| `background` | 平行通道、平滑顶底、不相交通道、回归通道、水平 Fib（回撤/扩展/趋势扩展）、形态与谐波族、三角/旋转矩形/圆弧/曲线、Anchored VWAP 带宽 |
| `background-drag` | 矩形、圆、椭圆、日期与价格范围、多空计划（position） |

各形状声明位置见 `shape/*` 的 `fillHit` 覆盖；新增形状按语义选择类别。

## 命中算法

`HitTester.hitTest` 对按 `zIndex` 从高到低排列的图元执行：

1. **手柄优先且与几何无关**：解析 `resolveAnchorHandles` / `resolveLineMidHandles` 组合手柄（含形状 `geometry.handles` 覆盖），命中半径内返回 `anchor` 或 `line-handle` 目标；未选中图元不产生中点手柄，锚点未齐的图元仍可命中锚点。
2. **本体**：对每个图元调用 `hitGeometry`：检查文字（按文字块度量）、填充面积（仅 `resolveFillHit` 为 `body` 时）、线段/轮廓边（`LINE_HIT_RADIUS = 6px`）；闭合 `outline` 只算描边，内部不自动成为本体。命中任一本体立即返回 `{ type: 'all' }`。
3. **背景**：只有所有图元都没有本体命中，才返回最高 `zIndex` 的 `background` 命中，并标记 `isBackground: true`。

背景永远排在最后：顶层背景填充不会遮挡底层线条拾取。同一图元的文字/线段/轮廓/body 填充命中都返回整图主体。

## 指针策略

- 背景命中不消费事件：无修饰键时清空选择后交还图表平移（`handleCursorDown` 返回 false）；悬停不返回命中，光标保持默认（`findDrawingHit` 过滤 `isBackground`）。
- 框选工具下背景命中不作为拖拽目标，按框选/空白处理；已选图元的 `background-drag` 填充按本体处理。
- `hitTestAt`（右键菜单、对象树 hover）只返回非背景的本体命中，口径与 `cursor` 点选一致（含已选 `background-drag` 升格）。
- 触摸统一按鼠标语义，背景同样穿透。

## 影响

- 未选中的通道、矩形、圆、三角、Fib、形态等填充不抓取指针；点填充改为触发图表平移。
- 矩形、圆、椭圆、日期价格范围、多空计划选中后可从填充拖动。
- 大周期 fib 切到小周期时档位线可能在视口外，指针只能通过框选、对象树或设置选中图元。
- 关闭背景填充与开启时行为一致：没有可见 `body` 面积就没有填充命中。
