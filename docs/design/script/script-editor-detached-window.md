# 脚本编辑器独立窗口

桌面端脚本编辑器工作区的工具栏提供“在新窗口打开”，通过普通同源浏览器窗口承载编辑器（`packages/vue/src/composables/chart/scriptEditor/impl/detachedWindow.ts`）。入口只在桌面设备（`deviceEnvironment.deviceType === 'desktop'` 且已结算）且 `window.open` 可用时渲染；移动端、平板与不支持的环境不显示按钮，直接调用也会显式失败。

## 页面与通信

- 新窗口由 `window.open` 打开空白同源页面，页面资源由独立包 `@363045841yyt/klinechart-script-editor`（`loadScriptEditorPageAssets()`）提供：入口脚本与样式固定为包内 `assets/editor.js`、`assets/editor.css`。资源加载失败会关闭窗口并把错误交回打开操作。
- 新窗口内运行独立 Vue 应用，挂载 `ScriptEditorHost`（`mode="window"`，`page="editor"`），并单独创建自己的 CodeMirror 与语言服务 Worker；不共享宿主的 Vue 实例、编辑状态或语言 Worker。
- 通信基于同源 `MessageChannel`：新页面先通过 `window.opener` 发送引导消息并携带端口，宿主校验 `event.source`、同源 `origin` 与频道名 `SCRIPT_EDITOR_WINDOW_CHANNEL` 后接受端口；之后只走专属端口，不依赖全局 `message` 广播。所有消息必须是可结构化克隆的数据，不传 Vue 引用或函数。

## 状态与消息

- 宿主 `useScriptEditor` 持有唯一权威编辑会话（标签、文档、草稿、保存、执行、输出）；独立窗口持有可克隆快照的本地副本。
- 新窗口本地立即更新源码/信任状态，并递增 `editVersion`；发送的命令（`draft` / `save` / `run` / `add-to-chart` / `create-copy` / `return`）始终携带最新草稿、`trusted`、`editVersion` 与 `activeTabId`，不等待上一条编辑确认。
- 标签导航（`select-tab` / `close-tab` / `move-tab` / `open-script` / `tree-action`）作为独立命令携带当前草稿发送，宿主先应用草稿再执行会话操作，并在处理后回发最新快照。
- 宿主按 `editVersion` 丢弃过期命令；活动标签不匹配时先回发快照纠正窗口。窗口只接受不低于本地版本的快照，旧确认不能覆盖新输入；会话日志随快照同步。
- `save` / `run` / `add-to-chart` / `create-copy` 在宿主会话中执行并回传结果/错误；独立窗口只上传草稿与命令，不直接访问工作区或指标注册表。
- `refresh-documents` 与 `clear-output` 为无草稿的会话消息，直接操作宿主会话。

## 生命周期与样式

- 打开窗口先等待新页面 `ready`，成功后把宿主快照发给窗口并 `dismissScriptEditor(navigation)` 关闭页面内编辑弹窗，保证同一草稿只有一个可见编辑器；宿主已打开独立窗口时再次打开只聚焦已有窗口。
- 关闭窗口（`pagehide`，包括浏览器关闭按钮，或窗口内“返回标签页”）：窗口发送携带最终草稿的 `return` 命令；宿主销毁窗口、重新打开导航层编辑详情页（`openScriptEditor(..., { page: 'editor' })`），草稿与用于保存的 `revision` 保持不变，只切换展示位置。
- 独立窗口打开期间若用户从图例等入口重新打开页面内编辑器，宿主监听导航层出现 `scriptEditor` 并销毁独立窗口，让弹窗成为唯一编辑器。宿主组件卸载或页面卸载会清理监听并关闭窗口。
- 主题与样式由 `mirrorDocumentShell` 镜像：复制 `html` / `body` 的 `class` 与内联样式，并把编辑器宿主上的 `--klc-*` CSS 变量写入新文档 `body`；`MutationObserver` 持续跟随 class、内联 style、`data-theme` 等变化。浮层通过 `provideFullscreenTeleportTarget` 指向窗口内宿主容器，避免解析回主文档。
- 适用范围：仅同源浏览器窗口（桌面 Chromium/WebKit/Firefox 等支持 `window.open` 的桌面环境），不提供 Document Picture-in-Picture 或跨源窗口链路。
