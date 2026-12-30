# 脚本身份与持久化

## 身份

脚本只有 `builtin` 与 `user` 两种 `identity`：

- 内置脚本由宿主以 `builtinSources`（浏览器构建时生成的 `builtinScriptSources`）或服务端只读目录提供，不进入用户持久化，不允许修改或删除；需要编辑时先创建副本为独立用户草稿。
- 用户脚本名称必须至少包含一个 Unicode 字母或数字（`[\p{L}\p{N}]`），中文名称与“副本”后缀保持独立展示；保存/恢复不依赖名称推导 ID。显示名称允许修改，但重名检查覆盖已注册指标/警报与用户库。
- 用户脚本 ID 由服务创建时分配 `script_<UUID>`，保存和恢复始终使用同一 ID，不从源码名称推导；详见 [稳定身份](./script-stable-identity.md)。

## 持久化

- 持久化通过宿主注入的 `ScriptPersistence`（`load(): Promise<ScriptWorkspace | null>`、`save(workspace): Promise<boolean>`、可选 `dispose`）完成：
  - 浏览器实现 `createIndexedDbScriptPersistence` 使用 Core 的 `createIndexedDbDocumentStore`，数据库 `@363045841yyt/klinechart-user-scripts-v2`，只保存一份 `{ scripts, folders }` 工作区文档；每个脚本保存 `id`、`source`、`revision`、`trusted`、`folder`，不保存编译产物。
  - 服务端组合根使用 `createFolderScriptPersistence`，从只读目录扫描脚本并映射稳定文件 ID；其 `save` 显式抛出只读来源错误，不提供半套写入。
- 工作区读取经 `decodeScriptWorkspace`（`scriptWorkspaceCodec.ts`）严格校验：脚本必须有非空 `id`、字符串源码、`>=1` 整数版本、布尔 `trusted`、规范化 `folder` 与合法 `kind`/路径；损坏或旧格式直接抛错，读取失败中止启动，不把异常当空列表后覆盖已有脚本。
- 脚本创建/更新/删除/文件夹操作由 `createScriptService` 串联队列串行提交：先校验身份冲突/引用/版本，再持久化完整快照，最后更新注册表或目录。
- 保存事务成功后发布新的运行定义；提交失败保留当前版本并释放未提交的编译句柄。同一 ID 的更新使用 `expectedRevision` 乐观并发校验，过期草稿被拒绝。
- 创建用户脚本默认 `trusted=false`；信任状态随文档持久化，修改/取消信任后旧定义会生成新的运行句柄与编译产物（可信状态是编译/执行后端选择的一部分）。

## 编辑器边界

编辑器仅对 `identity === 'user'` 的文档允许输入与保存；内置文档只读并提供“创建副本”。弹窗与独立窗口复用同一工作区和 `useScriptEditor` 会话；空白新建、文件树新建、复制文件都生成用户草稿，保存时才写入持久化。旧格式工作区没有迁移路径，codec 会拒绝并需清空/重建。
