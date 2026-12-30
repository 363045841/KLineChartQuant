# 轴宽稳定性与重新评估

纵轴宽度是所有可见 Pane 刻度与动态标签汇聚后的布局属性；轴宽变化会改变绘图区宽度，因此不能随每帧标签位数、负号或单位变化而抖动。

`ChartAxisColumns`（`engine/axisWidth/chartAxisColumns.ts`）负责左右轴带提交：

- 首次提交前，右侧信号以配置下限占位（`rightAxisWidth + priceLabelWidth`，`priceLabelWidth` 缺省 `DEFAULT_PRICE_LABEL_WIDTH` = 60）；左侧初始为 0。
- 每次帧末提交使用 `resolveAxisWidth(floor, requested, committed)`：有可见轴的侧取 `max(floor, requested, committed)`，已提交宽度只能被更宽的需求推开、不会自行收缩；该侧没有轴时为 0。
- 提交后进入锁定态（`locked = true`），后续帧继续按同一规则只扩不缩，覆盖滚动、缩放、拖拽、悬停与缩放动画期间，避免绘图区宽度中途跳动。

只有布局或配置生命周期变化才对下一帧重新评估轴宽（`unlock()` 使下一次 `commit` 传入 `committed = null`）：

- 容器尺寸/测量更新：`ChartViewportCommands.updateLayout`；
- 重置视图：`ChartViewportCommands.reset`（`resetChart`）；
- 设置变化：`ChartProjectSettings` 总是先 `unlockAxisWidth()`；
- 品种、周期或数据视图切换：`ChartMarket` 在提交主选择前 `unlockAxisWidth()`；
- 运行时投影失效：`RuntimeProjectionCoordinator` 的 `invalidateFrame` 触发 `unlockAxisWidth()`（Pane/轴绑定/指标图层变化）。

每次提交都会按共享侧宽重新布局列几何并写入各 Pane（`Pane.setAxisColumns`）与 `PaneGeometry`；左右轴带宽度由 `ChartAxisColumns.left/right` 暴露，分别对应 `ChartController.leftAxisEffectiveWidth/rightAxisEffectiveWidth`。
