# 脚本编辑器响应式与移动端导航

## 目标

脚本编辑器复用设置弹窗的响应式布局与统一导航体系，不复制第二套移动端组件树，不在会话中维护弹窗可见性影子状态。compact 视口是全屏二级页面，wide 视口保持双栏弹窗。

## 状态所有权

- **布局模式**：`features/layout` 提供的共享 `LayoutMode` 由工作台根持有，设置与脚本编辑器共同注入；不各自监听窗口宽度或声明独立断点。
- **页面与可见性**：统一导航层唯一拥有脚本编辑器状态。根层 `scriptEditor` 表示文件列表，带 `target: { page: 'editor' }` 表示编辑详情页，历史快照由 `historyState` 严格校验。`useScriptEditor` 只维护文档、标签和草稿会话，不再提供 `open` 状态。
- **导航适配**：`scriptEditorNavigation.ts` 只提供 `openScriptEditor`、`backToScriptFiles`、`dismissScriptEditor` 与派生函数；`KLineChart` 在打开文档/新建草稿/复制文件时推进详情层，`ScriptEditorHost` 通过事件把返回与关闭交回同一入口。
- **独立窗口**：`useScriptEditorWindow` 使用导航层关闭/恢复编辑器，不依赖会话开关；能力判断同时要求桌面设备，移动端不渲染“在新窗口打开”。

## 响应式结构与弹窗

- `ScriptEditorHost` 在 compact 下使用 `BaseModal presentation="fullscreen"`，铺满宿主交付的安全视口；移除固定 `80dvh`、`128px` 上限与内部留白。wide 保持居中弹窗且工作区 flex 填满弹窗可用高度。
- `ScriptEditorWorkspace`、`ScriptFileTree`、`ScriptTabsBar`、`ScriptEditorPanels`、`ScriptOutputEntry` 共用原有组件；compact 样式收归 `ScriptEditorWorkspace.vue` 自身作用域内统一维护，全部由 `data-script-layout="compact"` 驱动，不再另建全局覆盖样式层或在脚本组件中散写 `@media` 断点。
- 文件列表和编辑区同属内容页，统一使用 `--klc-color-ui-background` 内容表面；列表不单独设背景色，悬停与选中只消费全局 `hover / selected` Token。只读锁图标是中性元信息，使用 `klc-icon--mono` + `--klc-color-ui-muted`，不携带工具栏 `gold` 强调语义。
- compact 文件列表页显示全宽文件树并隐藏编辑区；编辑页隐藏文件树、显示活动工具栏、标签栏、编辑区与输出面板。两页节点保持挂载，隐藏侧使用 `inert` / `aria-hidden`，避免销毁 CodeMirror 状态与撤销历史。
- 焦点切换只落到页面容器，不自动聚焦输入框或 CodeMirror，避免移动端弹出键盘。

## 移动端优化

- 文件/文件夹行、活动工具栏、运行/添加按钮、标签关闭按钮、输出面板工具栏使用 `--klc-density-touch` 触控尺寸；标签关闭按钮在 compact 下常驻，不依赖 hover。
- 文件列表页不显示左侧活动栏；编辑页把活动栏折为顶部横向工具栏，隐藏桌面侧栏折叠入口。
- 输出/问题面板在 compact 且无日志、无错误时默认折叠；运行或文档错误仍自动展开。拖动命中区扩大为触控区域，日志行压缩为隐藏时间的两列布局。
- CodeMirror 保持现有移动端策略：只有 `deviceEnvironment.deviceType === 'desktop'` 且已结算时启动语言服务；移动端仅保留基础编辑与语法高亮。compact 下隐藏折叠槽位、压缩行号区并扩大搜索面板控件。
- 语言服务不可用时，编辑器右键菜单不再展示灰掉的 LSP 动作，只保留复制、粘贴、剪切等通用编辑操作。

## 约束

- 布局模式、页面层级与独立窗口开关分别只由共享 LayoutMode、统一导航层与 `useScriptEditorWindow` 派生，不在会话或组件内维护第二份可见性状态。
- 验证范围：`features/layout` 断点纯函数测试、统一导航层快照校验、`ScriptEditorHost` 的 compact/wide 与二级页面测试、`ScriptEditorWorkspace` 的移动端跳过语言服务测试，以及独立窗口的导航层关闭/返回与桌面能力门控测试。
