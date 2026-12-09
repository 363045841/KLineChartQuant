# Pane 轴控件与公共右轴宽度

右轴总宿主承载 Core 画布与 Vue 控件，占满整图高度，分隔线和底角都到底。`PaneAxisControls`
是纯轴带渲染器，消费布局给出的 top / height / width 与 `axisColumns`，内部为每条轴渲染一个
`PaneAxisSettings`，入口绑定的轴就是它所在的那一列，菜单不再列轴供用户选择。
原先挂在价格轴与时间轴交叉处的整图单一入口（`PriceAxisSettingsMenu`）已删除。悬停快捷按钮
（自动/对数）属于所在轴列，向上让出 24px 避免覆盖列底部 20px 的设置入口；默认隐藏，
由 Core 轴带指针命中发布的 `hoveredAxisId` 驱动显示。键盘焦点不改变可见性：点击入口后焦点
留在按钮上，快捷按钮仍随指针离开轴带收起；只有键盘导航（`:focus-visible`）才临时展开。

所有 Pane 共用右侧栏宽度。逐轴标签宽度决定每条轴的最低需求，剩余宽度由该 Pane
第一条轴吸收，保证单轴 Pane 的文字和快捷按钮都居中于完整右栏。多轴 Pane 继续按列布局。
原先只为最宽 Pane 补齐宽度，会使其它 Pane 的画布、文字中心和公共右栏不一致。

轴带由 `createPaneAxisBands` 从已提交 Pane 几何生成，只有两种：

- **Pane 带子**：`top = pane.top`、`height = pane.height`，只覆盖绘图区；
- **corner 带子**：只存在于右侧，`top = 绘图区底`、`height = bottomAxisHeight`，承载最后一条
  右侧轴列，占用底部时间轴右侧那一格。

左侧没有 corner 带子，所以最后一个 Pane 的设置入口和快捷按钮都停在绘图区底，不会落进
时间轴行。右侧最后一条轴列不再通过拉伸 Pane 带子实现，`endsAtChartBottom` 这类逐带子特判
和 `bottom: 0` 全部删除；组件只消费带子数据，不再判断自己是不是最后一条。

Core 在布局和轴列提交后都发布 paneGeometry，控件使用与画布相同的已提交宽度；
Vue 不读取 DOM 反推尺寸，不添加另一份宽度计算。轴列几何逐列参与相等比较：列宽不变但列的
轴身份变化时同样重发，避免入口指向已经换掉的轴。
