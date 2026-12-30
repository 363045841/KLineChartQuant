# Plot 填充与带状几何

`PlotFill` 通过两个 Plot ID（`from`/`to`）引用边界，不复制序列；契约位于 `packages/plot-contracts/src/plots.ts`。填充是逐 bar 结果：`PlotFill.colors` 与 `Plot.data` 同下标保存 CSS 颜色或 `null`，`visible` 控制整列显隐，不提供反转颜色、隐式透明度或默认颜色；透明度由 CSS 颜色本身表达。

## 生产与校验

- 脚本每次调用 `fill(from, to, color, title?, options?)` 输出当前 bar 的颜色：`null` 与未调用的 bar 都不填充；同一 `name` 的边界与显隐在一次运行内固定，不同 `title` 可引用同一对边界。`PlotCollector.onFill` 按名称登记填充并在对应下标写入颜色。
- 原生指标的 `fill.color` 回调按 bar 执行，接收主题颜色、位移后的两条边界值与下标；`projectPlots` 将结果物化为 `colors`，`show` 决定整列可见性。
- 填充分配只在生产者 `PlotCollector.collect` 与投影端 `projectPlots` 调用 `validatePlotFills`，两端都要求边界存在、为价格定位 Plot 且不是 OHLC Plot；Plot Layer 不重复校验，只在投影缓存解析一次端点。

## 几何

`buildFillBands`（`engine/plots/impl/fillGeometry.ts`）与绘制分离，结果进入 Plot 投影缓存：

- 每条边界按显示下标保存点表；遍历连续下标 `i` 与 `i+1`，任一端的下边界或两边界的任一端点缺失时跳过该段，孤立点没有面积。
- 颜色取右端 bar：`colors[i + 1 - from.offset]`；相邻两点之间整段使用右端颜色，交点和几何不推导颜色，右端颜色为 `null`/缺省时该段留空，且不延续前一颜色。
- 每个区间按两条边界的真实交点拆成不自交多边形，统一绕向；同朝向且共享边完全重合的相邻四边形合并成连续上下链，交点处起新链。
- 同色多边形聚合成同一 `fill` 原语的 `paths`，一次填充，避免透明色在相邻路径上重复叠加或出现接缝。
- 阶梯线（`stepline`/`steplinebr`）边界在每个相邻 bar 区间的水平中点分成两段，阶梯侧保持平台高度，普通侧继续线性插值，然后按真实交点裁切；填充不跨缺失数据生成面积。

## 坐标空间与可见性

填充两端的投影连通分量必须使用同一坐标空间：两端都是数据空间折线且当前帧有线性 `dataTransform` 时，整条填充使用数据空间（世界 x、价格 y），滚动与价格轴缩放只改变帧变换；若连通分量混合了屏幕图形或非数据空间 Plot，整个分量按屏幕坐标投影。`fill.visible === false` 跳过绘制；边界 Plot 自身隐藏（`visible === false`）不会隐藏仍启用的填充，边界仍参与范围与几何投影。
