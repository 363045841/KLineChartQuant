# DOM 图例与指标悬浮工具条

主图行情、指标参数及数值、比较商品图例和副图标题统一由 Core 独立 DOM renderer 展示（`engine/renderers/legend/impl/createLegendDomRenderer.ts`）。图例行由 Core 投影为 `LegendRow`，渲染器挂载到图表画布层，不经过 Vue 响应式路径。

## 节点复用与更新

- 展示数据直接从本帧上下文投影发送给 DOM renderer，不通过 Vue ref、computed 或 watcher；仅显式提供 `#legend` slot 时才订阅 Vue 上下文。
- renderer 按 Pane 与行 key 复用行容器、span、文本节点与按钮；高频更新先比较旧值，只修改变化的文本、颜色、样式与几何。更新期间不读取 DOM 几何，不估算鼠标命中区域；节点增删限于结构变化。
- 指标行的加载圈与错误条只读图例行上的 `loading` / `error`，它们来自实例目录的唯一运行时状态：当前计算身份还没有已提交结果时显示加载圈，结果报错时在行内展示错误文本。行情刷新与普通重算不改变该状态，DOM renderer 不推导加载态，规则见 [指标实例状态](../indicator/indicator-instance-status.md)。

## 文本、身份与取值

- Legend 显式消费字体 Token 的字体栈，固定 12px、字重 500、行高 18px 与 `tabular-nums`，避免继承页面字体影响指标文字的外观和宽度。
- K 线视图的 OHLC 行持续显示，鼠标进入或离开画布不新增或移除 OHLC 行；分时与 K 线行由 Core 按当前数据视图投影。
- Legend 取值索引只有一个来源（`resolveLegendValueIndex`）：有十字光标时取光标指向的 K 线，无光标时固定取最新一根 K 线，不取「可见范围最后一根」，因此数值不随视口平移漂移。拖动期间由交互状态作为唯一事实来源决定十字线可见性，DOM renderer 不保存上一帧文本快照。
- 指标身份只有一个规范：Kernel 的可见集合、用户配置与实例目录统一使用注册定义的对外规范 ID（`definitionId` / `displayName`），Legend 入口不再做二次身份转换；实例内部 `name` 只用于 renderer 命名与计算定义解析。

## 操作框与按钮

- 指标文本保持在唯一的 DOM 容器内，首个文本片段在 `.klc-legend-name`，独立操作框 `.klc-legend-frame` 依据名称容器包裹文字并向右扩展按钮区域。CSS hover / focus-within 只显示 frame，不改变文本的 padding、margin 或坐标；图标由 Core 图标包按需渲染，操作按钮图标 16px，收起控件图标 14px，颜色取主题 Token。
- 行与按钮拦截 `pointerdown` / `pointermove` / `dblclick`，避免画布指针流程被悬浮工具条触发；按钮点击调用 Core `legend.execute`，只有返回 `LegendUiRequest` 的动作才向 Vue 派发带指标身份与按钮矩形的 `LEGEND_UI_EVENT`。
- 按钮集合由 `projectLegendActions` 决定（上移/下移、副图上移/下移、更换、移动、编辑脚本、显示/隐藏、设置、关闭、时间周期菜单），DOM renderer 不按领域分发行为。设置按钮请求打开 `ParamsDialog` 参数 UI，复用指标参数更新链路；时间周期菜单请求由宿主打开，提交后调用 `legend.update`；替换选择器提交时调用 `legend.replace`。
- 隐藏指标按钮把实例状态写入 `hidden`（展示配置，不参与计算身份）：主图卸载绘制 Layer、副图卸载 renderer 与坐标轴，均保留实例、计算与图例行；行上标记 `data-hidden`，CSS 以灰度与透明度置灰文字，工具条按钮图标反映当前状态（显示为睁眼、隐藏为划线）。再次点击恢复绘制。

## 主图收起与清理

- 主图图例整块可收起：当 Core 判定可收起时，收起按钮显示；点击只提交 `setMainCollapsed` 意图，状态由 `LegendManager.mainCollapsed` 持有。收起态隐藏全部主图已发布行，收起按钮移动到首行坐标（图例顶部），并在图标右侧显示当前主图指标数量；再次点击展开，全部行恢复显示，按钮回到末行下方并隐藏数量。收起只切换已有 DOM 行的显示，不重新发布或删除节点，也不影响指标曲线与数据。副图标题行与自定义 `#legend` 插槽不参与该切换。规则见 [图例收起入口](legend-collapse.md)。
- 隐藏图例、切换视图、清空数据、删除 Pane 及销毁图表时清理对应 DOM；`clear()` 同时复位渲染器本地折叠显示状态并隐藏收起按钮。自定义 `#legend` 插槽仍由使用者控制；legend 配置采用 `LegendOptions`，是否展示默认主图图例由 `options.legend.visible` 决定，见 [图例配置](legend-configuration.md)。
