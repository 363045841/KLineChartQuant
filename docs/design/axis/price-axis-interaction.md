# 价格轴菜单与手势交互

## 菜单与重置

价格轴与时间轴交叉区域的入口复用 Vue 的 DropMenu，分为轴类型、纵轴模式、重置和位置四组。设置通过已有 `handleSettingsChange` 写入 controller，不增加独立状态。

价格轴仅保留一个 DOM 主机及一套刻度、装饰标签、十字线和交互实现。`priceAxisPosition` 设置决定该主机位于绘图区左侧或右侧，菜单位置组选项仅改变 flex 顺序，移动时不重新创建 Canvas、不改变价格范围。原来的独立左轴 renderer 与 layer 已移除。

ChartController 的 `resetMainPriceAxis` 转发主图 `resetPriceTransform`。手动缩放已提交到 kernel 的 `range`，仅清除 PriceScale 的临时变换不能恢复初始范围，因此重置同时清空 `range`；下一帧按可见行情重新初始化。重置保留轴类型与范围模式。

重置使用点击时当前可见 range 的 Max/Min，滚动后的视图按新的可见行情适配，不恢复首次加载的价格范围。

`resetRange` 同时用于品种切换与用户重置，使手动范围的清除保持单一入口。

## 手势命令的边界

交互层只产生指针事实：命中的 Pane 与轴、按下的 clientY、像素增量与缩放锚点。范围状态、手动/自动判定、Pane 的轴集合与多轴原子写入都归 `ObjectAxesApi`。

- `panPane(paneId, deltaY)`：绘图区纵向平移。对象绑定按对象展开，同一条轴会出现多次，因此命令按 Pane 的轴集合派发，每条手动轴只平移一次；所有新范围在一次 `batch` 写入后只投影一次。自动口径不参与，整图平移不会把自动轴固化。
- `zoomAxis(axisId, deltaY, anchorY)`：滚轮与价格轴拖动共用的缩放入口。自动口径先用当前显示范围冻结为手动，再围绕锚点缩放；模式与范围在同一次写入中接管，`A` 快捷按钮读同一份状态，随同一次提交更新。
- 低层 `translate` / `scale` 只接受已手动的轴，供显式命令使用；手势命令不直接调用它们。

## 滚轮缩放

价格轴与绘图区是兄弟 DOM 节点，Vue 在共同父节点接收滚轮事件。Core 的 `handleWheelEvent` 按事件目标分流：右侧价格轴交给 `InteractionController`，绘图区沿用时间轴缩放。

轴上的滚轮先按 `deltaMode` 把行、页增量换算成像素，单次限制 `±100px`；滚轮是离散档位，再乘 `0.1` 折算成拖动像素后交给 `zoomAxis`。拖拽或捏合会话中忽略价格轴滚轮。

## 价格轴拖动

按下价格轴时记录抓取点 `anchorY = mouseY - pane.top` 与 clientY；每次 move 的增量同样限制 `±100px` 后交给 `zoomAxis`。锚点在会话内固定，抓到的价格停在指针下，与滚轮缩放保持同一锚点语义。

按下本身不写轴状态；第一次实际移动才接管自动口径，因此单击不移动不会把 `A` 关掉。

## 缩放几何

`PriceScale` 只负责纯数学，不持有缩放状态：

- `factor = exp(-deltaPx × 0.01)`，新跨度 = 旧跨度 / `factor`
- 锚点比例 `u = (anchorY - paddingTop) / contentHeight` 在缩放前后保持不变
- 滚轮向上、价格轴向上拖都是放大；向下是缩小

`PriceScale` 的缩放支持可选的 pane 内 Y 锚点。在原生刻度空间中，根据缩放前后的范围差补偿中心位移，使鼠标下的价格保持原坐标，并计入上下 padding。

绘图区的纵向拖拽仍只平移已经手动的轴：自动口径不会被横向平移顺带固化。子图按 pane 能力进行缩放。

逐轴范围与手动状态见 [价格轴范围与逐轴状态](price-axis-range-and-panes.md)。
