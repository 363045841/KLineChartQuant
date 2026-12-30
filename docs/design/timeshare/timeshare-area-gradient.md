# 分时面积渐变与昨收参考线

分时涨跌面积以 `fill` 原语的 `fade` 区间表达；单日与五日分时共用 `projectTimeShare` 与 `createTimeSharePainter` 实现。

## 渐变色

- 面积从主题 `timeShareAreaUp` / `timeShareAreaDown` 原色向同色透明衰减；`fade.fromY` 取该侧相对昨收的最远价格像素位置，`fade.toY` 取昨收基准线像素位置，允许向上或向下衰减；范围外钳制到 `0/1`。
- Canvas 渐变终点由 `transparentEnd(ctx, color)` 生成：经 `ColorResolver` 解析出的原色 RGB 配合 alpha 0，不写成 `rgba(0,0,0,0)`。浏览器不会向黑色插值，面积中段不会发灰或发暗，直接融进真实背景。
- 原色 alpha 与 `fill.opacity` 与渐变覆盖率相乘；WebGL/WebGPU 在片元阶段按屏幕逻辑 Y 计算覆盖率后与目标合成，Canvas 使用渐变填充同一路径。
- 颜色值通过 `ColorResolver` 统一解码（常见 hex 直接解析，其他 CSS 颜色经 1×1 Canvas 读回），主题预设与颜色覆盖的任意合法写法落到同一结果，渲染端不自行解析颜色字符串。

## 昨收参考线

`projectTimeShare` 在有效昨收下为每个交易日生成一条 `[4, 4]` 虚线（`timeSharePreClose`、1px）：

- 单日分时水平范围是当日几何段 `[startX, endX]`，覆盖整个内容宽度，不按首尾数据点内缩；
- 五日分时每段使用该交易日槽位带 `[bandStartX, bandEndX]`，各交易日独立绘制；
- 基准无效（非正或非有限）时不生成参考线，也不生成涨跌面积，但价格线与均价线继续绘制；
- 面积在每次穿越昨收处插入精确交点并拆成单侧条带，条带内部不会跨基准线。

数据与几何边界来自帧级 `timeShareGeometry.days` 与 `timeShareGeometry.segments`，渲染器不重新推导交易时段。
