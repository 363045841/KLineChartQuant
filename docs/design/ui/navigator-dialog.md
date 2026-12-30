# 公共 Navigator 弹窗契约

本文规定需要目录页面、搜索定位或列表详情的弹窗如何接入公共 `NavigatorDialog`；单表单、确认与进度类弹窗不属于 Navigator 弹窗。

## 弹窗分类

- **Navigator 弹窗**：需要目录页面、搜索定位或列表详情的弹窗统一使用 `NavigatorDialog`，开合、页面切换与返回统一走 NavigationService / History。当前包括设置、指标选择器、警报脚本选择、新增警报、指标模板、图元设置与 Agent 会话设置等。
- **品种搜索弹窗**：主品种与比较商品共用独立的 `SymbolSearchDialog`，采用单列搜索、品类 chips、聚合源筛选与结果列表，不使用 Navigator 的两栏/页面体系；仍通过 `symbolSearch` 历史层控制开合。聚合源管理入口由业务方通过操作插槽注入。
- **原语弹窗**：单表单、确认与进度类弹窗不进入 Navigator 与 History 层，继续基于 `BaseModal` 原语实现，例如 `ParamsDialog`、`PriceAlertDialog`、`DrawingTemplateSaveDialog`、`IndicatorTemplateNameDialog`、`LayoutNameDialog`、`BatchStockDialog`、`ExportProgressDialog` 与 Provider 删除/详情确认弹窗。
- `BaseModal` 只作为原生 dialog 底层原语；`NavigatorDialog` 与 `ModalSheet` 复用其壳层，不属于业务弹窗分类的例外。

## 组件边界

- `packages/vue/src/components/common/navigation/types.ts`：`NavigatorGroup` / `NavigatorPageDescriptor` / `NavigatorItemDescriptor` / `NavigatorTarget` / `NavigatorSearchResult` 唯一契约。
- `NavigatorDialog.vue`：受控弹窗外壳与页面状态解析，不直接引用业务 store。父级通过 `open` / `target` / `groups` / `defaultPage` 与标题、搜索文案配置接入，通过 `select` / `back` / `close` / `update:searchQuery` 对接 History 层；缺失的目标页面属于宿主接线错误，直接抛错。
- `impl/navigatorLayer.ts`：设置与指标选择器层的查找、根层/目标层压栈与关闭辅助；`NavigatorLayerKind` 只包含 `settings` 与 `indicatorSelector`。`features/navigation/impl/historyState.ts` 校验写入 `history.state` 的每种层载荷及可选 `target` 形状，并校验设置页、指标选择器页、脚本编辑器页与移动菜单标识等已知运行时枚举。
- `NavigatorPanel.vue` / `NavigatorGroups.vue` / `NavigatorResults.vue`：统一搜索框、目录、分组标题与结果模型；支持外部受控 `searchQuery` 以复用远程搜索，分组标题与页面图标起点对齐。
- `NavigatorDetail.vue`：统一滚动详情、唯一横向/纵向内容安全间距与底部动作区；弹窗内容不得再自行添加水平 inset。
- 各业务弹窗只声明自己的分组/页面投影和详情内容，页面图标必须一页一语义，不再维护自己的响应式断点、顶部 tabs 或开关状态。
- 指标选择器的目录分组只由 `useIndicatorSelectorModel` 投影 `ChartController` 目录与收藏，公开 `useIndicatorSelector` 只组合该模型、控制器动作与 History 导航。
- 图元设置等设置型弹窗所有修改即时 `applyDrawingSettings` 提交，不保留预览/确认/取消草稿事务。

## 历史层映射

| 弹窗 | 层种类 | 载荷 |
| --- | --- | --- |
| 设置 | `settings` | 可选 `target: NavigatorTarget<SettingsPageId>`，page 为设置页，item 为设置项 |
| 指标选择器 | `indicatorSelector` | 可选 `target: NavigatorTarget<IndicatorSelectorPage>` |
| 商品搜索 / 比较商品 | `symbolSearch` | 仅 `owner`，用于隔离多个选择器实例；弹窗内容由 `SymbolSearchDialog` 承载 |
| 警报脚本选择 | `alertScriptSelector` | 可选 `target` |
| 指标模板 | `indicatorTemplate` | 必需 `owner`，可选 `target` |
| 图元设置 | `drawingSettings` | 必需 `drawingId`，可选 `target` |

所有层的根层不带 `target`：宽屏显示默认详情，compact 显示 Navigator；选择目标后压入带 `target` 的层，返回键 `pop()`，关闭键 `dismiss(kind)`。系统返回与浏览器返回因此与弹窗按钮走同一条路径。响应式布局与焦点策略见 [Navigator 响应式布局与焦点策略](settings-dialog-responsive.md)。
