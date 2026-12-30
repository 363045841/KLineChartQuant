# 统一导航服务

本文规定 `packages/vue/src/features/navigation` 的历史层栈契约、动作语义与失败边界；导航弹窗的业务分类见 [公共 Navigator 弹窗契约](navigator-dialog.md)。

## 唯一事实来源

1. `features/navigation` 是唯一导航与 History 所有者，`NavigationService` 的层栈是唯一逻辑事实来源，并把完整快照串行持久化到浏览器 History 的 `history.state.kcqNavigation`。
2. 每个可返回界面层在 `NavigationLayerMap` 中声明种类与完整载荷，不存在 `active`、`top`、`isOpen` 等派生字段。`NavigationHistoryState` 只保存 `{ kcqNavigation: readonly NavigationLayer[] }`，写入时合并宿主 `history.state` 的其它字段。
3. 每次导航动作把完整层栈快照写入历史；历史端口 `NavigationHistoryPort` 负责读写快照、移动历史与订阅 `popstate`。初始没有本服务数据时写入空层栈。
4. 组件只能通过注入的 `NavigationService` 读取层栈或调用 `push` / `replace` / `pop` / `dismiss`，禁止直接访问 `window.history` 或监听 `popstate`。宿主未提供导航服务时 `useNavigationService` 直接抛错；`useOrProvideNavigationService` 用于独立子树。
5. `push` 压入一层并新增历史记录；`replace` 原位替换栈顶层且不新增返回步骤；`pop` 返回一步，通过 `history.go(-1)` 触发 `popstate`；`dismiss(kind)` 关闭指定种类层及其上方所有层（例如从设置详情页点击 X 关闭整个设置弹窗），通过一次 `history.go` 跳转，避免快速重复点击产生多次后退。
6. 层栈在动作调用时立即收敛到目标状态，History 写入按队列串行执行：存在尚未完成的 `history.go` 遍历时，后续 `push` / `replace` 等命令排队等待对应 `popstate` 到达后再提交，禁止在撤除下层界面后把新层同步写进即将被回退的旧历史项。若外部历史导航抢占了待完成遍历，则以浏览器实际快照为准并丢弃尚未落地的排队命令。
7. 原生 WebView（`packages/mobile/android/.../MainActivity.kt`）通过 `history.state.kcqNavigation` 快照判断是否存在可返回层：存在则让 Web 调用 `history.back()`，统一触发 `popstate`；全屏时先退出全屏，WebView `canGoBack()` 仅作为旧页面历史兜底，最后才退出应用。

## 已声明的层种类

`NavigationLayerMap` 当前包含：

- Navigator 主层：`settings`（可选 `target`）、`indicatorSelector`（可选 `target`）。
- 查询与选择层：`symbolSearch`（仅 `owner`，弹窗内容与筛选状态由专用 `SymbolSearchDialog` 和查询状态负责）、`alertScriptSelector`（可选 `target`）、`indicatorTemplate`（`owner`、可选 `target`）。
- 编辑器与面板层：`panel`（`panelId`）、`scriptEditor`（可选 `target`，根层为文件列表，`{ page: 'editor' }` 为编辑详情）、`agentSessions`。
- 图表弹窗与移动界面：`commandPalette`、`batchStock`、`drawingSettings`（`drawingId`、可选 `target`）、`periodSheet`、`layoutSheet`、`workspaceTabs`、`mobileMenu`（`menu`）。

典型接线：

- 设置：根屏与详情页都是 `settings` 层；关闭按钮用 `dismiss('settings')`，返回箭头与系统返回用 `pop()`。
- 脚本编辑器： `scriptEditorNavigation.ts` 的 `openScriptEditor` / `backToScriptFiles` / `dismissScriptEditor` 映射打开、返回与关闭；编辑会话不持有可见性开关。
- 侧边面板：`panel` 层承载当前 `panelId`，切换面板用 `replace`；Agent 会话抽屉使用 `agentSessions` 层。
- 移动端周期面板、同屏布局面板、工作区标签菜单、底部菜单分别使用 `periodSheet`、`layoutSheet`、`workspaceTabs`、`mobileMenu` 层；打开新导航层的操作可先 `replace` 当前菜单层。

## 失败语义

- 解析 `history.state.kcqNavigation` 遇到未知 `kind`、非法字段或未知设置页/指标选择器页/脚本编辑器页/移动菜单标识时显式抛错，不默默回退到空栈。
- 直接对 `NavigationService` 空栈调用 `pop` / `replace`，或栈中没有指定 `kind` 时调用 `dismiss`，属于调用方错误，直接抛错。
- 业务关闭入口对“层已不存在”保持幂等：`dismissNavigatorLayer`、`dismissScriptEditor`、`openSettings(..., null)` 等先检查目标层是否存在再调用 `dismiss`，避免重复关闭触发错误。
