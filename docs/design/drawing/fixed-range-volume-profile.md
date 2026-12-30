# 固定区间成交量分布

本文规定 `fixed-range-vp` 的锚点、价格网格、分桶、价值区与显示参数契约；不覆盖脚本 SVP/PVP（见 [自适应成交量分布](./adaptive-volume-profile.md)）。

## 锚点与区间

- 两个输入槽位均为 `{ free: 'x', storage: 'vertical' }`：只点击/持久化时间，文档只保存 `time`；锚点价格不参与任何计算。
- `axisLabels` 只注册时间轴，不产生锚点价格标签。选取范围由 `min/max` 逻辑索引界定并夹到当前已加载数据 `[0, seriesData.length - 1]`；区间为空时几何返回 `null`。
- 选择手柄由几何返回，落在 POC 横线的左右端点上，拖动只改时间。
- 几何与命中/价格范围共享 `ShapeGeometry`；`geometry()` 只消费传入的 K 线切片，不在渲染或命中路径取数。

## 价格网格与分桶

- 价格跨度取区间内所有 `volume > 0` K 线的 `low..high`；`volume` 缺失或非有限按 `0`；没有成交量时不生成分布。
- 行数为 `params.rows`（默认 24，1–500，整数）；`rowH = (max - min) / count`。跨度为零时退化为 1 行、`rowH = 1`。
- 分桶采用估值规则：一根 K 线的 `open / high / low / close` 任一落入某行（越界行夹到首/末行），整根成交量计入该行且同一行只计一次；方向按 `close >= open` 分为 up/down。
- 直方图宽度按 `widthPct%` 乘锚点时间水平像素跨度，再按该行总成交量占最大行成交量的比例缩放；`side = 'left' | 'right'` 决定从左侧还是右侧锚点贴边生长。每行 up/down 按各自占比横向切分；价值区内的行使用更实的 `vaUpColor` / `vaDownColor`，价值区外使用 `upColor` / `downColor`。

## 价值区

- POC 是总成交量最大的行；并列时取索引最小（价格最低）的行。
- 价值区从 POC 行开始，每一步比较上下两侧各两行的合计成交量，向合计更大的一侧扩展至该侧边界（最多两行，到达数组边缘时只吸收剩余行），直到累计量达到 `valueAreaPct / 100`；并列时向下扩展。该平局与扩展规则是 Vela 固定区间分布语义，与曲线/会话成交量分布实现不同，不合并为带策略参数的同一函数。
- `VAH = rows[vaTo].price + rowH`，`VAL = rows[vaFrom].price`，`POC = rows[poc].price + rowH / 2`。

## 水平线与发展线

- `showVah` / `showVal` / `showPoc` 分别控制 VAH、VAL、POC 三条水平线；每条线横跨两个锚点的时间区间（`x0..x1`，不是只覆盖直方图），各自声明独立颜色（默认 VAH/VAL `@token:ui.muted`、POC `@token:foreground`）与线型（`solid | dashed | dotted`）。
- 线宽继承图元 `style.strokeWidth`；`styleSpec({ strokeColor: false, strokeStyle: false, text: false })` 不暴露无效的全局描边色/线型/文字设置。
- 发展线可选：`showDevelopingPoc` 输出逐根累计的 POC，`showDevelopingVa` 输出价值区上沿与下沿；网格必须先由整段区间确定，再在同一网格上逐根累计（不逐根重新分桶），至少两个点才形成开放轮廓。

## 自动范围与边界

- `priceRange` 返回 `[min, min + rowH × rows]`，自动缩放不漏掉直方图。
- 不使用锚点价格作为分布上下界；不按 `close` 单独过滤 K 线；POC 只由横线表达、不生成文字读数；不在几何层兼容旧 `point` 锚点快照。
