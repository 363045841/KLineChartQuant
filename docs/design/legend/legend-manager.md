# 统一图例管理

图例通过 `ChartController.legend`（实现为 `LegendManager`）统一查询与写入。`list/get/create/update/remove/move/moveTo/replace/execute` 管理指标、比较品种和自定义行，`setMainCollapsed/canCollapse` 管理主图整块收起；`context`、`rows`、`mainCollapsed` 是只读信号。创建返回稳定图例 ID，后续操作始终使用该 ID。

## 身份与领域委托

- 指标和比较品种仍以各自领域状态为唯一事实来源；图例操作委托指标、Pane 与 `ComparisonCommandsApi` 的现有写原语，不复制领域集合。自定义行由图例模块持有。
- 主图/副图指标图例 ID 为实例 ID；比较品种 ID 为 `comparison:${完整品种身份}`；自定义 ID 使用 `custom:` 命名空间。
- `create` 接受指标、比较品种或自定义输入；`update` 只接受适用于该条目种类的字段（指标参数/显隐/时间周期可见性、自定义文本/显隐、比较显隐），不适用范围返回 `false`；`remove` 删除所属领域内容或自定义行；`move` 在同 Pane 内换位；`moveTo` 把指标迁移到已有 Pane 或先建 Pane 再移动；`replace` 原位替换指标定义。

## 帧投影

`ChartRenderer` 在帧末把全部 Pane 的帧上下文一次性交给 `LegendManager.projectFrame`。主副图共享指标标题取值与格式化，管理器通过 `batch` 原子发布 `context` 与 `rows`：

- `context` 是主图左上角完整上下文，`context.rows` 提供主图展示行；`rows` 包含所有 Pane 的展示行（行情装饰、指标行、比较行、自定义行）。
- 自定义 Vue `#legend` slot 与默认 DOM 渲染器使用同一份投影数据；`legend.visible` 只控制默认主图 DOM 的显示，外部模板仍能读取完整投影（见 [图例配置](legend-configuration.md)）。
- 比较品种按主图当前时间戳读取自身真实行情：无十字线时使用主图最新时间戳，有十字线时使用指向时间戳。价格直接使用真实 close，涨幅沿用比较折线的基准；缺失行情或基准显示 `—`，不生成虚假的 0%。原始匹配行情（`bar`）同时暴露给外部模板。隐藏品种仍保留同一份行情与基准投影，只从曲线绘制和轴范围中排除。
- K 线行情行在收盘价右侧依次显示涨跌额与 `(涨跌幅%)`，两者作为一组读数只空 1/4 格（如 `+2.00(+20.00%)`），与其它字段保持常规间距；基准为取值索引所指 K 线的前一根收盘价，无十字线时取最新一根。首根 K 线没有前收，直接省略涨跌文本，不生成虚假的 0%。分时行情行复用同一套涨跌读数，以当日/首日前收为基准，涨跌额、涨跌幅、两位小数、括号格式与颜色规则和 K 线完全一致；前收无效时与 K 线一样保留行情行，只省略涨跌文本。涨跌文本颜色随正负取涨跌色，读数为零用正文色。

## 操作与宿主事件

每条展示行的 `actions` 声明按钮集合、标签与边界状态，规则集中在 `legend/impl/projectLegendActions.ts`：

- 自定义行没有操作按钮；比较品种只有隐藏/显示与删除（`toggle-visibility`、`close`）。
- 指标行包含 `move-pane-up` / `move-pane-down`（按 Pane 顺序计算可用性）、同一 Pane 内实例数不少于 2 时的 `move-up` / `move-down`、脚本指标才有的 `edit-code`、`settings`、`move-to`、`replace`、`toggle-visibility`、`close`，以及 K 线周期下用于时间周期可见性的 `more`。主图与副图使用同一套规则，不按图例类型分支。
- DOM renderer 按集合展示按钮并调用统一 `execute`。显隐、关闭、排序与 Pane 移动在 Core 执行；`replace`、`settings`、`edit-code`、`move-to` 与 `more` 返回 `LegendUiRequest`，renderer 附带触发按钮矩形后以 `LEGEND_UI_EVENT` 发给宿主；宿主 `useLegendUi` 打开指标选择器、参数设置、脚本编辑器、移动菜单或时间周期菜单，替换提交时调用 `legend.replace`。
- 收起状态属于图例领域 `LegendManager.mainCollapsed`；只有已选择主品种且主图存在指标行时 `canCollapse()` 为真，无指标行时拒绝收起并在帧投影时自动回到展开态。DOM renderer 只显示/隐藏已有行并提交切换意图，不持有业务收起状态。

## 唯一实现位置

- 图例行情读数（价格精度、涨跌符号与括号格式、成交量/额缩写、涨跌颜色）只在 `legend/impl/legendQuote.ts` 定义，K 线与分时共用；成交量/成交额按万/亿缩写，图例不拼接单位（分时 volume 的“手”由数据契约定义），投影层只提供原始数值。
- 图例四个语义颜色槽只在 `legend/impl/legendColors.ts` 投影，主图上下文与副图标题共用。
- 行文本片段的间距在投影层解析为每段的最终值（首段为 0），DOM renderer 只写 `margin-left`。
- 图例行统一由 `legend/impl/legendRow.ts` 创建，主图、副图与自定义行共用同一套行盒几何与文本间距解析；行几何常量（行盒高度、间距、紧凑断点、收起控件高度）只在 `legend/impl/legendGeometry.ts` 定义，`LegendRow.y` 是行盒顶部，DOM 直接使用该坐标。行盒按文本行高上移半行距，保证行情行的上、左内边距一致。
- 图例是叠加 DOM 浮层，不参与 Pane 布局高度、价格坐标或内容区裁剪，见 [Pane 内容区与图例叠加](../chart/pane-header-inset.md)。
