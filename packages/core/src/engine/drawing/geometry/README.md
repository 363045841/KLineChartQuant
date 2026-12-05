# geometry — 坐标、投影与纯几何

`engine/drawing/geometry/` 承载绘图子系统的纯几何计算：锚点坐标换算、帧投影、线表、
填充多边形、标签布局、线性回归与线段视口裁剪。对外契约在 `types.ts`，实现在 `impl/`。

## 模块边界

本目录负责：

- 锚点逻辑坐标（时间戳 + 价格）↔ 屏幕坐标换算、`resolveDrawingPointer`。
- 把当前 Pane 的图元投影为帧数据（`ResolvedDrawingObject` + 绘制原语列表）。
- 图元的线段构成与手柄声明、通道填充多边形装配、标签布局、回归计算、线段裁剪。

本目录不负责：

- 指针事件会话与命中：属 `interaction/`。
- 绘制到 canvas：属 `render/`。
- 持久化：属 `model/`。
- 通用的点/矩形/线段几何谓词（`pointInCircle`、`pointInRect`、`pointInPolygon`、`pointToSegmentDistanceSq`、`segmentIntersectsRect` 等）：属 `foundation/geometry`。

## 目录结构

```text
geometry/
├── types.ts            # 跨子模块契约（锚点/指针/线表/标签布局）
└── impl/
    ├── coordinateUtils.ts    # 坐标换算、指针解析
    ├── frameProjection.ts    # 图元 → 帧数据投影
    ├── linearRegression.ts   # 回归通道线性回归
    ├── outline.ts            # 圆/椭圆/圆弧/贝塞尔/旋转矩形/三角形轮廓
    ├── labelLayout.ts        # 线段标签布局
    └── lineClipping.ts       # 线段视口裁剪（Cohen–Sutherland）与延长线求交
```

## 依赖

- `foundation/plugin/types.ts`：`DrawingPrimitive` 等渲染 primitive；`Point` 来自 `foundation/geometry`；`foundation/tokens`。
- `engine/drawing/types.ts`：图元领域模型契约。
- `shape/`：`DrawingType.geometry` 是形状几何的唯一来源，`frameProjection` 只做投影与公共 primitive 适配。
- `render/impl/`：`frameProjection` 消费 `DrawingStore` / `DrawingTypeRegistry`。
- `magnet/`：`coordinateUtils` 在落点解析时按 `magnet/types.ts` 的配置调用 `snapPointerToOhlc`。

## 约定

- 几何计算保持纯函数、无状态，便于单测。
- 线段、填充与轮廓都由 `DrawingType.geometry` 产出；绘制、命中、手柄不得各自推导锚点对。
- 锚点手柄由 `drawing.anchors` 投影；预览形状在锚点不足、`geometry` 为 null 时仍必须显示已落下的锚点手柄。
- 磁吸相关依赖为 `geometry → magnet`（契约与吸附函数）、`interaction → magnet`；`frameProjection` 仍因框选投影依赖 `interaction/impl/selectionMarquee.ts`。
