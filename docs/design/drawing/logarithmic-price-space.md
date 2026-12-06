# 绘图几何的价格空间

## 问题

对数价格轴上，屏幕上等距对应的是价格等比，不是等差。绘图几何若在价格上做等差插值，档位线在对数轴上会落在与刻度不一致的位置：0% / 100% 仍与锚点重合，中间档位却逐步偏移，越靠中段偏差越大。

斐波那契档位是最直接的例子。锚点 A=10、B=1000 的对数轴上，0.5 档应该在屏幕上居中，也就是价格 100（几何平均）；按价格差线性插值会得到 505，屏幕上明显偏向 B 端。

## 契约

`geometry/types.ts` 定义价格的运算空间：

```ts
export type PriceSpace = 'price' | 'log'
```

`geometry/impl/priceSpace.ts` 提供三个纯函数：

| 函数 | 职责 |
| --- | --- |
| `toPriceSpace(value, space)` | 价格 → 运算空间的值；对数空间取自然对数，非正价格归一为 NaN |
| `fromPriceSpace(value, space)` | 运算空间的值 → 价格 |
| `priceSpaceOf(scaleType)` | 轴类型 → 运算空间；`ScaleType.Log` 为 `'log'`，其余为 `'price'` |

对数空间在对数轴上只与坐标轴的 `log10(price) + 常量` 相差一个正的常数因子，等距与斜率这类仿射不变性质不受影响。

## 空间从哪里来

`DrawingProjection` 增加 `space` 字段，形状层据此决定插值口径：

- 帧投影从 `context.pane.yAxis.getScaleType()` 取值（`frameProjection.createProjection`）；
- 命中侧重建投影时从 `PaneLayoutInfo.scaleType` 取值（`HitTester.createProjection`）。`PaneLayoutInfo` 因此增加 `scaleType` 字段，由 `createDrawingMethods` 的两个 Pane 查询填 `pane.yAxis.getScaleType()`。

形状层不读视口、不猜轴类型；投影是唯一口径来源，绘制与命中用同一份。

## 斐波那契档位在价格空间内插值

Fib 回撤、二点扩展与三点趋势扩展的档位价格统一由 `levelPrice(basePrice, swingStart, swingEnd, ratio, space)` 计算：先把摆动两端与基准价映射进 `space`，按 ratio 插值，再映回价格。只保留这一份实现，旧的「价格差线性插值」变体已删除。

- 两点工具（回撤 / 二点扩展）：`base = A`、摆动 `A → B`，0% / 100% 恒落在两个锚点上，中间档随刻度类型变化；
- 三点趋势扩展：`base = C`、摆动仍是 `A → B`，对数轴的 100% 档是 `C × (B / A)`，不是 `C + (B - A)`。

对应对数轴截图反解的一组锚点（A=127171.75、B=60417.05、C=87397）：线性口径 100% = 20642.30，对数口径 100% = 41520.77，与 TradingView 读数一致；0% 两边都是 C=87397，所以肉眼只看到 100% 对不上。0.5 档在对数轴上是两锚点的几何平均。

TradingView 用「Fib levels based on log scale」开关表达同一口径。这里不新增每图开关：档位口径跟随 Pane 的刻度类型，与「几何跟着轴走」的既有约定一致。

## 江恩档位保持线性

江恩箱 / 扇 / 方的价格档位显式传 `'price'`，不跟随 Pane 刻度类型。江恩的几何定义是「按价格差等比缩放」：1×1 射线穿过第二锚点，档位间隔就是价格差；改按对数插值会改变几何语义，也会让同一张图在切换坐标轴时失真。TradingView 的江恩工具同样按价格差定义，没有 Fib 的「基于对数刻度」开关。

因此 `'price'` 是显式决定，不是兼容回退；对数 Pane 下的线性档位由用例锁定（江恩箱档位值、1×1 穿过第二锚点）。

## 非有限档位价：跳过该档，不进自动范围

`toPriceSpace` 对非正价格统一返回 NaN（`Math.log(0)` 的 -Infinity 与负价的 NaN 都归一为 NaN）。Fib 几何在每个档位投影前判断 `Number.isFinite(price)`，不满足就跳过：不画线、不生成填充带、也不把价格并入 `priceRange`。

原因：`priceRange` 会聚合成 Pane 的自动价格范围，混入 NaN 会让整段自动范围失效。跳过单档只损失一个对数轴无法表示的档位（例如基准价为负），锚点价格仍按原逻辑参与范围。

## 验证

- `pnpm type-check` 通过；
- `packages/core` 的 `src/engine/drawing/shape/__tests__` 与 `src/engine/drawing/geometry/__tests__` 全部通过。新增用例覆盖：
  - 对数轴两点工具的 0.5 档等于几何平均；
  - 对数轴三点趋势扩展的 100% 档等于 `C × (B / A)`，与 TradingView 读数相差 0.2% 以内；
  - 江恩箱 / 扇在对数 Pane 下仍按价格差；
  - `toPriceSpace` 对零与负价返回 NaN。
