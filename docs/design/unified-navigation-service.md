# 统一导航服务

## 问题

移动端 WebView 的系统返回键和全面屏手势只驱动浏览器历史记录。SPA 的设置页和其它浮层只维护组件内状态，没有历史记录，因此返回键会直接退出应用。

同时，每个弹窗各自维护 `open` 状态、`back` / `close` 方法，会形成多套导航语义和影子状态。

## 决策

1. 新增 `packages/vue/src/features/navigation` 作为唯一导航服务，History API 是唯一事实来源。
2. 每个可返回界面层在 `NavigationLayerMap` 中声明种类与完整载荷；不存在 `active`、`top`、`isOpen` 等派生字段。
3. 每次导航动作把完整层栈快照写入 `history.state.kcqNavigation`，组件的只读层栈是当前历史项的响应式投影。
4. 组件只能通过注入的 `NavigationService` 读取层栈或调用 `push` / `replace` / `pop` / `dismiss`，禁止直接访问 `window.history` 或监听 `popstate`。
5. 原生 WebView 通过 `history.state.kcqNavigation` 快照判断是否存在可返回层：存在则让 Web 调用 `history.back()`，统一触发 `popstate`；全部关闭后退出应用。WebView 的 `canGoBack()` 对纯 `pushState` 历史不可靠，仅作为旧页面历史兜底。
6. `pop` 表示返回一步；`dismiss(kind)` 表示关闭该界面及其上方所有层（例如从设置详情页点击 X 关闭整个设置弹窗）。

## 接入范围

- 设置：根屏与详情页都是 `settings` 层；关闭按钮用 `dismiss('settings')`，返回箭头与系统返回用 `pop()`。
- 脚本编辑器：根层 `scriptEditor` 表示文件列表，带 `target: { page: 'editor' }` 的层表示编辑详情页；关闭按钮 `dismiss('scriptEditor')`，返回与系统返回 `pop()`；打开文档、复制文件等操作通过 `scriptEditorNavigation` 进入详情页，编辑会话不持有可见性开关。
- 侧边面板：`panel` 层承载当前 `panelId`，切换面板用 `replace`。
- Agent：`agentSessions` 抽屉层与 `settings` 层复用同一服务。
- 图表弹窗：命令面板、批量股票、图元设置分别作为独立层接入。

## 失败语义

- 解析 `history.state` 遇到未知 `kind`、非法字段或未知设置页时显式抛错，不默默回退到空栈。
- 空栈调用 `pop` / `replace`，或栈中没有指定 `kind` 时调用 `dismiss`，属于调用方错误，直接抛错。
- 导航动作会把层栈快照同步投影到内存，避免快速重复点击产生多次 `history.go` 队列。
