# 统一轴宽估算

主图、副图和自定义脚本共用最终轴标签收集结果。`measureAxisLabels`（`engine/axisLabels/impl/measure.ts`）与布局/绘制共用同一份文本解析（`resolveValueLabelLines`）与字符宽度估算（`metrics.ts`/`text.ts`），按字符组成、字号和留白估算所需逻辑像素宽度，不使用 Canvas `measureText`。估算采用保守字符宽度，允许不同系统字体下存在少量留白差异。

每个值轴只有一个宽度需求：完整标签集（刻度、指标、最新价、十字线与绘图标签）一起估算，不按静态/覆盖相位拆分，也没有相位更新开关。精度、正负号、单位、百分比、字号与倒计时通过实际文本自然影响估算。标签每帧全量收集一次，本帧收集完成后提交宽度；宽度变化时调整轴画布，使用同一份完整标签集重画轴，不重跑主图和指标。

## 列几何是唯一来源

- `estimateAxisWidths` 对每个轴记录 `byAxis[axisId]`；同一 Pane 内按 `side` 累加；左右侧总宽取所有可见 Pane 的最大值（Pane 垂直排列，不能跨 Pane 累加）。
- `ChartAxisColumns.commit` 以配置下限（左 `leftAxisWidth`，右 `rightAxisWidth + priceLabelWidth`）夹取侧宽，再对每个 Pane 的每一侧调用 `layoutSideAxisColumns`：按该侧轴列顺序取逐轴标签宽，`deficit = max(0, committedWidth - Σ列宽)` 并入**该侧第一列**，保证 `Σ列宽 === 该侧轴带宽度`。因此每个 Pane（不只是最宽 Pane）的该侧首列吸收缺口，共享同一侧总宽。
- 提交结果写入 `Pane.setAxisColumns` 与 `PaneGeometry`，同一份数据同时驱动：
  - 轴列标签与区间带的绘制位置；
  - 轴 canvas 尺寸（`PaneRenderer` 使用已提交列几何与轴带宽度，不在运行时测量父元素 `clientWidth`）；
  - 轴命中测试（`axes.hitTest` 按列几何判断）；
  - 宿主控件区宽度（`paneGeometry` 中的轴带宽度/列矩形；
  - `axisLayout.leftWidth/rightWidth` 与 `ChartController.leftAxisEffectiveWidth/rightAxisEffectiveWidth`（右侧首帧前以配置下限占位）。

禁止在消费方再次夹下限或自行测量，否则同一轴栏会出现多个宽度。
