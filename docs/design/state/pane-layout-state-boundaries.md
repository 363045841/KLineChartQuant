# Pane 配置、几何与指标实例的边界

本文规定 Pane 配置、像素几何、分隔线拖拽与指标实例之间的当前契约；不描述历史修复过程。

## 配置与比例

- `paneSpecs` 是 Pane 配置的唯一事实来源（`id`、`ratio`、可选 `visible` / `minHeightPx` / `capabilities`）；`paneRatios` 只从 `paneSpecs` 派生。布局提交接收完整规格快照，补丁中的新比例必须参与可见比例归一化；完整配置（含 capabilities）相同则不发布通知。
- `ratio` 表示可见 Pane 的相对权重；隐藏 Pane 保留配置权重但不参与可见比例归一化。新副图沿用初始分配：只有一个 price Pane 时，新份额为已有可见总权重除以（已有可见 Pane 数量 + 2），归一化后首个副图为 3:1；已有 Pane 之间的权重比不变。
- 容器尺寸、DPR、最小高度与 gap 只影响本次像素投影，不写回用户比例；只有用户拖动边界时才把实际像素分配转换为新的配置权重。显隐与最小高度约束不改变配置比例。

## 几何与投影

- Core 布局统一生成 `paneGeometry` 与 `axisLayout`，只包含高度大于零的可见 Pane；坐标相对绘图区，单位为 CSS 像素。`axisLayout` 同时承载左右轴带、corner 带、轴宿主宽度与时间轴高度；Vue 控件不再观察 canvas、读取 `offset` 或 CSS 变量拼装第二套轴带。
- 轴列宽由渲染帧的标签测量经 `commitAxisWidths` 提交到 Pane 状态（`Pane.setAxisColumns` 保存每列 `axisId`、`side`、`left`、`width`），几何与轴列布局不进入布局持久化。命中、拖拽、十字线与标签绘制消费同一份已提交列几何。
- 高度按可见 Pane 相对权重与最小高度分配：`fitPaneMinimums` 在最小高度总和超过预算时按比例压缩最小高度；`computePaneHeights` 按权重分配并锁定不足最小高度的 Pane，按累计边界取整保证总高度守恒；极小容器允许零高度，Pane 间 gap 受绘图区预算限制（`min(配置 gap, plotHeight / (count - 1))`）。
- 隐藏 Pane 不参与高度布局：运行时矩形高度归零，`PaneRenderer.setVisible(false)` 释放常驻画布与按需表面后备存储；再次可见由后续 resize 重建。命中与分隔线只消费已提交的可见 `paneGeometry`，不读取隐藏 Pane。
- Pane 内部命中采用半开区间 `top <= y < top + height`；分隔线位于上侧 Pane 底边（`top + height ± 5px` 命中带），返回上方 Pane ID。

## 分隔线拖拽

- 拖拽在按下时捕获起始规格、相邻 Pane 像素高度、绘图区可用高度、gap 与最小高度；`resize(totalDeltaY)` 以相对按下点的总位移计算，只调整相邻两 Pane，总位移夹在两侧最小高度之间，不向其他 Pane 借空间。
- 回到原点（位移为 0）恢复原始配置权重，不把最小高度约束下的像素占比永久写成配置；外部配置、gap、默认最小高度或绘图区高度改变后旧会话失效（返回 `false`）；`pointercancel` / `lostpointercapture` 只终止会话并保留已提交结果。

## 投影与 Vue 容器边界

- 布局投影由 Chart 管理的运行时投影协调者执行；指标管理器只按实例、定义和容器结构差异投影计算计划与图层。比例、显隐、最小高度或轴刻度变化不拆装指标资源，只更新布局/投影。
- 容器身份以 `paneId` 为准，主图默认身份按 `MAIN_PANE_ID` 确定（不按数组索引推断），重排 API 不新增主图必须位于索引 0 的限制。
- Vue 容器投影保留全部实例（`useIndicatorManager` 读取 `indicators` 与完整 `paneLayout`，只把有实例的 Pane 显示为副图槽位）。定义开关关闭时删除该定义的全部实例并只回收变空的用户副图；删除单个实例按 `instanceId` 寻址；显式删除 Pane 才删除整个容器。清空副图复用聚合命令 `clearPanes`，完整重排按 `paneId` 一次调用 `reorderPanes`；Vue 上下移动只交换用户副图槽位，保留主图与系统容器位置。

## 验证边界

`packages/core/src/engine/pane/__tests__/objectAxes.test.ts`、`engine/state/__tests__/paneState.test.ts`、`engine/__tests__/chart.panes.test.ts` 与 `engine/__tests__/chart.indicators.test.ts` 覆盖比例更新与无变化通知、隐藏命中、拖拽事件拆分一致性、邻接限制、容器高度不足、多实例开关以及批量操作提交次数；布局恢复、指标晚加载与容器 resize 不得改写用户比例配置。
