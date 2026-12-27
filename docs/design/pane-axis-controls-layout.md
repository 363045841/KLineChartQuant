# Pane 轴控件与公共右轴宽度

右轴总宿主承载 Core 画布与 Vue 控件，占满整图高度，分隔线和底角都到底。轴控件的几何只来自 Core 输出的 `ChartAxisLayout` 快照，Vue 不再自行拼装轴带或计算另一套高度。

## 单一几何来源

- Core 的 `PaneProjection.publish()` 在同一次原子提交中发布 `PaneGeometry` 与 `ChartAxisLayout`。
- `ChartAxisLayout` 同时包含 `leftWidth`、`rightWidth`、`timeAxisHeight` 与全部 `bands`；每个 band 带有 `kind: 'pane' | 'corner'`、`top`、`height` 和精确轴列矩形。渲染器、x 轴画布、轴宿主宽度和设置控件消费同一份几何。
- 轴带只有两种：
  - **Pane 带子**：`top = pane.top`、`height = pane.height`，只覆盖绘图区；
  - **corner 带子**：只存在于右侧，`top = 绘图区底`、`height = bottomAxisHeight`，承载最后一条右侧轴列，占用底部时间轴右侧那一格。
- 左侧没有 corner 带子，最后一个 Pane 的设置入口停在绘图区底；右侧最后一条轴列不再通过拉伸 Pane 带子实现，`endsAtChartBottom` 这类逐带子特判和 `bottom: 0` 全部删除。

## 控件盒模型

- `PaneAxisControls` 直接消费 Core 给出的 band 与列矩形，只负责绝对定位，不判断轴带类型或重新推导尺寸。
- `PaneAxisSettings` 根节点是显式 grid 单元格；普通 Pane 入口使用统一 Token 高度，corner 入口 `height: 100%` 跟随时间轴 band 高度，不再硬编码像素值。
- 设置按钮在 grid 单元格内 `width: 100%; height: 100%; display: grid; place-items: center`，图标 `display: block; margin: auto`，不依赖 `control-button` 的 inline-flex 行盒或 tooltip 包装层的百分比上下文。
- 快捷按钮浮层相对入口自身高度 `bottom: calc(100% + 2px)` 定位，入口高度变化时不会覆盖或偏离按钮。
- 原先挂在价格轴与时间轴交叉处的整图单一入口（`PriceAxisSettingsMenu`）已删除。悬停快捷按钮（自动/对数）属于所在轴列，默认隐藏，由 Core 轴带指针命中发布的 `hoveredAxisId` 驱动显示；键盘焦点只有 `:focus-visible` 才临时展开。

所有 Pane 共用右侧栏宽度。逐轴标签宽度决定每条轴的最低需求，剩余宽度由该 Pane 第一条轴吸收，保证单轴 Pane 的文字和快捷按钮都居中于完整右栏。多轴 Pane 继续按列布局。

Core 在布局和轴列提交后发布几何，轴列几何逐列参与相等比较；Vue 不读取 DOM 反推尺寸，不添加另一份宽度或高度计算。
