# Navigator 弹窗的响应式布局与焦点策略

本文规定公共 `NavigatorDialog` 在 wide / compact 两种空间下的布局结构、组件职责与焦点落点；弹窗分类与历史层映射见 [公共 Navigator 弹窗契约](navigator-dialog.md)，导航历史语义见 [统一导航服务](unified-navigation-service.md)。

## 布局模式

布局模式由 `features/layout` 唯一监听窗口宽度并派生，断点为 `COMPACT_LAYOUT_MAX_WIDTH = 719`：不超过该宽度为 `compact`，否则为 `wide`。`useOrProvideLayoutMode` 让弹窗复用宿主提供的模式，独立组件树缺少宿主时自行创建一份。

- `NavigatorDialog` 是唯一公共弹窗骨架，复用 `BaseModal`：wide 为居中双栏（Navigator 侧栏 + 详情），compact 使用 `presentation="fullscreen"`并在 Navigator 与详情两屏间切换。
- compact 根层只展示 Navigator；`target` 存在时展示详情并显示返回按钮，隐藏的一侧保持挂载并用 `inert` 与 `aria-hidden` 隔离。布局结果写入 `data-dialog-layout`，组件内不散写断点。
- `NavigatorPanel` 固定搜索框、目录或搜索结果，以及 `OverlayScrollArea`；支持外部受控搜索词（商品远程搜索复用同一查询）。
- `NavigatorGroups` / `NavigatorResults` 渲染公共 `NavigatorGroup` / `NavigatorSearchResult` 契约与公共搜索模型。
- `NavigatorDetail` 提供独立滚动详情、内容安全区、底部 `ModalActions` 与焦点入口。
- `BaseModal` 只保留原生 dialog 原语与 header/body/footer，不提供 tabs 插槽；弹窗内部不再使用 Tab 组件表示页面切换。

## 导航接线

路由与 History 的唯一所有者是 `features/navigation` 的 `NavigationService`。各业务弹窗的适配模块（如 `components/settings/navigation/impl/settingsNavigation.ts`、`composables/chart/scriptEditor/impl/scriptEditorNavigation.ts`、`composables/symbol/useSymbolSourcePicker.ts`）只读取层栈并调用 `push` / `replace` / `pop` / `dismiss`，不直接操作浏览器 `history`。父级通过 `NavigatorDialog` 的 `open` / `target` / `groups` 与 `@select` / `@back` / `@close` 更新层；点击目录或搜索结果压入目标层，返回箭头与系统返回走 `pop()`，关闭按钮与遮罩走 `dismiss(kind)`。

## 焦点策略

设置域与公共 Navigator 禁止把搜索框或表单控件作为打开/跳转的自动焦点目标，避免移动端弹出虚拟键盘：

- `NavigatorDialog` 使用 `initial-focus="container"` 把初始焦点落在表面容器；
- compact 切换页面只聚焦详情容器（`NavigatorDetail.focus()`）或当前 Navigator 页面链接（`NavigatorPanel.focusActive()`），不回退到搜索框；
- 设置定位 `useSettingsJump` 只滚动与高亮，不调用 `focus()`；
- 商品搜索的搜索词由用户主动输入，打开弹窗不自动聚焦（`SearchField` 的 `autofocus` 默认关闭）。

## 验证边界

`resolveLayoutMode` 覆盖 compact / wide 阈值；设置与各重写弹窗测试覆盖 compact 单屏切换、返回 Navigator、焦点落点、搜索结果选择与 History 关闭。
