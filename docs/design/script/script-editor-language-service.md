# 脚本编辑器语言服务

编辑器保留 CodeMirror，通过独立语言 Worker 提供 TypeScript 语义能力：补全、悬浮类型、参数签名、诊断、跳转、重命名与格式化。编辑器不执行草稿，也不从 QuickJS/原生运行时枚举补全候选；静态诊断与运行时校验分离。

## 包与类型来源

- 语义核心在 `packages/script/src/language/`，由 `@363045841yyt/klinechart-script/language` 暴露：`createScriptLanguageSession`、`currentValueType`、源文件路径与转换契约。执行编译器和语言 Worker 使用同一会话实现与同一份转换规则（见 [语义层](./script-semantic-layer.md)）。
- 编辑器适配与 Worker 在独立 AGPL 包 `packages/script-server`（`@363045841yyt/klinechart-script-server`）：`createScriptLanguageSupport()` 装配 CodeMirror 扩展并管理 Worker 生命周期。图表包通过动态 `import()` 按需加载该包，不把它编进 Apache 发布物；未安装或加载失败时编辑器退化为无语言服务的编辑/语法高亮。
- 类型资源由 `packages/script/scripts/generate-editor-resources.mjs` 生成到 `src/editor/resources.ts`（构建时运行，check 模式只校验）：
  - `src/editor/globals.d.ts.txt` 描述注入的全局 API，只作为虚拟脚本程序的入口声明；
  - `src/contracts/**`、`src/Library/**`、`src/series/**`、`src/request/**`、`script` 的类型文件与 `plot-contracts/src/**` 作为虚拟 `/node_modules/` 文件；
  - 仅嵌入 TypeScript `lib.es2022.d.ts` 标准库（无 DOM / Node API），不从网络或 CDN 获取声明。
- 虚拟类型程序在 `createScriptTypeEnvironment()` 中创建，`ScriptLanguageSession.updateSource()` 同步文档，`setLibraries()` 同步内置库（`ta`、`volumeProfile`）与用户库文档的类型模块；宿主额外注入但未出现在文档列表里的库目前只参与运行时不进入编辑器类型目录。

## 会话与功能

- 每个编辑器打开时按需创建独立语言 Worker（Vite Worker 产物）；同一编辑器标签切换复用同一个 Worker，更新当前源码。Worker 内通过 Comlink 暴露 RPC：
  - CodeMirror 适配 `@valtown/codemirror-ts`：文档同步、补全（`getAutocompletion` 直接转换 TypeScript 完整候选，不按历史名称白名单过滤）、lint（`getLints`）、悬浮（`getHover`，类型与位置映射）。
  - 参数签名：`getSignatureHelp` 调用 TypeScript `getSignatureHelpItems`，由 `scriptSignatureHelp` 以 tooltip 展示；查询基于当前光标位置，文档或选区已变化时返回的旧响应被丢弃。
  - 跳转：`getNavigation` 支持 definition / declaration / typeDefinition / implementation；位置先在当前虚拟文档生成再经转换映射回原文；外部声明文件以只读代码片段携带。
  - 重命名：`renameSymbol` 只接受合法标识符，拒绝涉及只读声明文件的跨文件改名，返回原文上的 `TextChange[]` 由宿主一次事务应用。
  - 格式化：`formatDocument` 复用同一语言服务生成原文编辑。
- 当前值语法糖的类型与位置均由转换记录驱动：悬浮查询使用 `currentValueType` 显示被物化引用的当前值类型，未被物化的引用显示语言服务原始签名；编辑器不重新识别语法糖。
- 运行编译器与编辑器共用参数/库类型规则：`input.*` 参数按变量名读取，用户库通过 `defineLibrary` 源码生成类型模块并可在完成/诊断中使用。

## 生命周期与边界

- Vue 在 `deviceEnvironment` 已结算为桌面且编辑器宿主挂载时按需启动语言服务（只读内置脚本也会挂载同一编辑器）；格式化只在桌面、语言服务就绪、当前文档可编辑且无语言错误时可用。移动端/平板只保留基础编辑与语法高亮。关闭弹窗或卸载组件时释放 Comlink 代理、移除监听并终止 Worker，各会话不共享源码或推导结果。
- 语言服务加载失败在弹窗/问题面板显示错误；保存仍走源码仓库与 Script Worker 的 QuickJS/原生编译校验，静态诊断不替代运行时校验。
- 编辑器支持 TypeScript 语法并由执行编译器去类型转译（`compileScript`），不引入额外的用户脚本类型检查门禁；全局声明与注入形态必须一致，不能用编辑器补丁掩盖声明漂移。
- 发布构建：`script-server` 以 ES 库产物发布，语言 Worker 以模块相对 URL 输出；`script-editor` 的独立页面构建把 vue 编辑器、CodeMirror 与语言服务 Worker 内联为一个页面脚本与样式。
- 验证：`packages/script-server/src/__tests__/`（语言 Worker、签名、悬浮、导航、改名）、`packages/script/src/language/__tests__/`（语义会话、类型补全、库类型）。
