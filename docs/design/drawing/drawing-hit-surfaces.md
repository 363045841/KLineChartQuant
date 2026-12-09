# 图元填充的命中面

## 背景

填充长期被当作命中本体：`HitTester` 只要指针落在任意 `ShapeArea` 内就命中整图。斐波那契把档位之间的半透明填充也输出成 area（`FIB_FILL_ALPHA = 0.06`），于是大周期画的 fib 切到小周期后整屏都是"可拖动区"，图表无法平移、空白处也无法取消选择。

问题不在某一个工具，而在缺少一份"填充算不算命中面"的契约。现在把这份契约放到图元类型上，按 TradingView 的两级命中模型实现。

## 契约

```ts
export type DrawingFillHit = 'body' | 'background' | 'background-drag'

export interface DrawingType {
  /** 填充在命中中的类别；基类默认 body。 */
  readonly fillHit: DrawingFillHit
}
```

- `body`：填充就是图元本体，指针落在其中即命中。
- `background`：纯背景，指针按下穿透给图表平移。
- `background-drag`：背景，但图元被选中后填充升格为本体，可从填充拖动。

判定只有一处：`resolveFillHit(mode, selected)`（`shape/base.ts`）把声明式策略与选中态合成 `body` / `background`。`background-drag` 不外泄，消费方只看到两态。

`ShapeArea` 不再带 `role`：可见填充只有一种；原先唯一的隐形命中区是江恩箱的整框，按 TV 语义网格空隙本来就不该抓鼠标，已一并删除。`HitResult` 增加 `isBackground`，这是指针策略唯一需要的额外信息。

## 各图元的归属

| `fillHit` | 图元 |
| --- | --- |
| `body`（基类默认） | 文本/备注/标注框、放大镜、成交量分布、价格行为区（FVG、订单块）、箭头标记 |
| `background` | fib 回撤/扩展/趋势扩展、四种通道、形态填充、三角/旋转矩形/圆弧/曲线、Anchored VWAP 带宽 |
| `background-drag` | 矩形、圆、椭圆、日期与价格范围、多空计划 |

## 命中算法

1. 手柄优先，且与几何无关：锚点未齐的图元也能抓住锚点。
2. 按 zIndex 从上往下找本体（文字、线段、描边、`body` 填充）；`background-drag` 且已选中时按本体算。
3. 所有本体都没有，才返回最顶层背景填充。
4. 闭合 `outlines` 只算描边，内部不算本体；填充的命中面完全由 `fillHit` 决定。

背景永远是最后一级：顶层填充不会遮挡底层线条的拾取。

## 指针策略

- 背景命中不消费事件：清空选择（无修饰键）后交还图表平移；悬停不返回命中，光标保持默认。
- 框选工具：背景命中直接开始框选，不拖动已选图元。
- `hitTestAt`（右键菜单、对象树 hover）：只返回本体，口径与点选一致，含已选中填充的升格。

## 依据

TradingView 的命中分 body / background 两级：background 在鼠标按下时穿透、排序在所有 body 之后；`backgroundHitTarget = MovePoint` 的图元（矩形、圆、椭圆、区间与多空计划）在选中后允许从填充拖动。公开 API `PrimitiveHoveredItem.isBackground` 是同一概念的平台侧暴露。

TV 触摸时会把 background 计入命中；本实现统一按鼠标语义，触摸同样穿透。

## 影响

- 未选中的通道、矩形、圆、三角、江恩箱不再从填充内部抓取，点填充改为平移。
- 矩形/圆/椭圆/区间/多空计划选中后仍可从填充拖动。
- 关闭背景填充与开启时行为一致：都没有 background 命中。
- 大周期 fib 切小周期时档位线可能在视口外，指针只能通过框选、对象树或设置选中图元；这是 TV 同样的取舍。
