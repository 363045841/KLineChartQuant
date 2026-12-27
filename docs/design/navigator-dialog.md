# 公共 Navigator 弹窗契约

## 决策

所有需要页面切换、搜索定位或列表选择的弹窗统一使用公共 `NavigatorDialog`，不再维护
`DialogFrame`、`SymbolSearchDialog`、`ModalSearchBar` 或 `BaseModal` tabs 插槽等并行结构。

## 弹窗分类

- **Navigator 弹窗**：需要目录页面、搜索定位或列表详情的弹窗统一使用 `NavigatorDialog`，
  开合、页面切换与返回统一走 NavigationService / History，包括设置、指标选择器、
  商品/比较商品搜索、警报脚本选择、指标模板与图元设置。
- **原语弹窗**：单表单、确认与进度类弹窗不进入 Navigator 与 History 层，继续基于
  `BaseModal` 原语实现，例如 `ParamsDialog`、`PriceAlertDialog`、
  `DrawingTemplateSaveDialog`、`IndicatorTemplateNameDialog`、`LayoutNameDialog`、
  `BatchStockDialog`、`ExportProgressDialog` 与 Provider 删除确认弹窗。
- `BaseModal` 只作为原生 dialog 底层原语；`NavigatorDialog` 与 `ModalSheet` 复用其壳层，
  不属于业务弹窗分类的例外。

## 组件边界

- `components/common/navigation/types.ts`：`NavigatorGroup` / `NavigatorPageDescriptor` /
  `NavigatorItemDescriptor` / `NavigatorTarget` 唯一契约。
- `NavigatorDialog.vue`：受控弹窗外壳与页面状态解析，不直接引用业务 store。
  父级通过 `open` / `target` / `groups` 和 `select` / `back` / `close` 接入 History 层。
- `impl/navigatorLayer.ts`：设置与指标层的查找、校验与压栈辅助；`impl/historyState.ts` 校验所有
  Navigator 层可选 `target`，包括 `symbolSearch`、`alertScriptSelector`、`indicatorTemplate`、
  `drawingSettings`。
- `NavigatorPanel.vue` / `NavigatorGroups.vue` / `NavigatorResults.vue`：统一搜索、目录、分组标题与结果模型；
  分组标题与页面图标起点对齐，支持外部受控搜索词以复用远程搜索。
- `NavigatorDetail.vue`：统一滚动详情、唯一横向/纵向内容安全间距与底部动作区；弹窗内容不得再自行添加水平 inset。
- 各业务弹窗只声明自己的分组/页面投影和详情内容，页面图标必须一页一语义，不再维护自己的响应式断点、
  顶部 tabs 或开关状态。
- 指标选择器的目录分组只由 `useIndicatorSelectorModel` 投影 `ChartController` 目录与收藏，
  公开 `useIndicatorSelector` 只组合该模型、控制器动作与 History 导航，不再维护旧选择器 controller、
  独立搜索或启用状态。
- 图元设置等设置型弹窗所有修改即时 `applyDrawingSettings` 提交，不保留预览/确认/取消草稿事务。

## 历史层映射

| 弹窗 | 层种类 | target |
| --- | --- | --- |
| 设置 | `settings` | 设置页面与设置项 |
| 指标选择器 | `indicatorSelector` | 指标分组页面与定位条目 |
| 商品搜索 / 比较商品 | `symbolSearch` | 聚合来源页面；`owner` + `mode` 隔离实例 |
| 警报脚本选择 | `alertScriptSelector` | 脚本页面 |
| 指标模板 | `indicatorTemplate` | 指标/模板页面；`owner` 区分实例 |
| 图元设置 | `drawingSettings` | 设置页面对应 `settingTabs` 页面 |

所有层的根层不带 `target`：宽屏显示默认详情，compact 显示 Navigator；选择目标后压入带 `target`
的层，返回键 `pop()`，关闭键 `dismiss()`。系统返回与浏览器返回因此与弹窗按钮走同一条路径。
