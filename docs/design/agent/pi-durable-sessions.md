# Pi 持久化会话

本文规定应用会话如何建立在 `@earendil-works/pi-durable` 的官方会话、文档与存储之上，以及应用保留的目录元数据、分支与数据边界。宿主进程装配见 [Agent 宿主架构](agent-host-architecture.md)。

## 运行时装配

浏览器与 Node 共用 `openDurableExecution(storage)`：用 Pi `createModels()` 创建模型集合、`createRegistry()` 创建工具注册表，通过 `Harness.open(storage, { models, registry, settings: { retry: { enabled: false } } }, BACKGROUND_CONTEXT)` 打开宿主并调用 `harness.resume()` 推进已提交任务。生成失败不自动重试，一次失败即结束运行并交给用户手动重试。

`AgentSessionService` 只做应用适配：

- 官方 `Conversation.id` 是数值 ID，应用层以十进制字符串作为会话标识，解析非法时抛 `SESSION_NOT_FOUND`。
- 运行由 `submitAgentRun` 把工具安装为会话扩展（`defineExtension` + `execution.registry.install`）、在 `conversation.configure` 写入模型、思考强度、工具与系统提示词，再通过事务内 `conversation.admit(tx, ...)` 提交 `type: 'input'` 或 `conversation.submit({ type: 'continue' })` 提交继续运行。工具实现标记 `replay: 'unsafe'`，中断后的工具不自动重放。
- 取消调用 `conversation.abort(BACKGROUND_CONTEXT)`。生成、模型请求、工具调度与任务状态由官方 Harness 管理，OpenAI SSE 只由 Pi 官方 Provider 解析，应用不重复处理 `delta`、`done` 或 `[DONE]`。
- 会话视图消费官方 `Conversation.watch()` 与 `Conversation.entries()`：`AgentApplicationService` 建立官方 `ConversationTranscript`，把 watch 推送合并进完整读取结果（`AgentTranscriptView` 含官方记录、条目流、文档与标题），并负责 `loadEarlier` / `fillGap` 分页与缺口填充。Vue 直接渲染官方条目与 `pi.live`，不自行重建流式过程。

## 应用保存的状态

- **`KqSessionDoc`**（kind `kq.session`，version 2，`scope: 'conversation'`，`history: 'latest'`，`fork: 'current'`）：保存标题状态 `{ kind: 'untitled' | 'auto' | 'manual' }` 与最近活动时间 `updatedAt`。文档 v1 的字符串标题在官方迁移链中转为 `manual`；标题生成与替换规则见 [会话标题](agent-session-title.md)。
- **用户输入条目**：用户消息内容是唯一事实来源，内容为有序 part 列表（文本与图片）。`startRun`、重试与编辑重发通过 `submitAgentRun` 提交用户条目 kind `kq.user`，不带额外展示字段；`continue` 不追加用户条目。旧会话 `pi.user` 或纯字符串正文都从模型消息 `content` 归一读取，展示、编辑与重新生成共用同一份内容；旧会话里遗留的 `data.prompt` 不再读取。图片在宿主提交前按目标模型限制完成缩放、转码与校验（坏图或不支持图片的模型显式失败），单条消息图片数量有统一上限；需要追溯缩减尺寸时由 Pi 返回的说明作为消息文本 part 一同保存。
- **工具展示字段**：工具调用把 `presentation`（label、presentation、inputSummary）通过 `api.details` 写入运行中槽位与最终 tool-result 的 `details`，最终结果同时保存 `summary`、`evidence`、`citations`、`failure` 等字段。
- **不保存自建运行日志或回放器**：运行状态来自官方 `Submission` 与 `pi.live`（含流式 partial、思考、工具进度与 `runFailure`）；应用没有第二套 UI 事件日志或历史编解码器。

## 会话生命周期

- `list()` 分页扫描全部官方会话记录，跳过带 owner 的会话，读取每个主会话的 `KqSessionDoc` 快照；缺少文档的会话不进入目录，目录按 `updatedAt` 倒序。
- `create()` 以 ownerless 创建新 Conversation，并在同一事务写入 `KqSessionDoc` 初始 `untitled` 与 `updatedAt`。
- `rename()` 要求非空标题，把文档写为 `manual` 并刷新 `updatedAt`。
- `delete()` 通过 `tx.retireDoc(KqSessionDoc, ...)` 退休会话文档，使其从目录移除；官方历史记录保留在存储中，不会被物理删除。
- `watch()` 先确认 `KqSessionDoc` 存在（缺失抛 `SESSION_NOT_FOUND`），再 `conversation.watch()` 并返回初始视图、标题与停止函数。
- `startRun()` 与官方入队在同一事务中完成：若标题仍为 `untitled`，从首条输入派生自动标题写入 `auto` 并刷新 `updatedAt`；提交类型为 `input`。返回 `AgentRunStart`，首次物化自动标题时附带标题生成所需的回答 Promise。
- `continue()` 提交官方 `continue`，不追加用户消息、不创建分支，只刷新 `updatedAt`。
- 重命名、删除与标题写回都通过 `Harness.commit` 的文档事务完成；`KqSessionDoc` 每次写入完整快照。

## 分支语义

重试（`retry`）与编辑重发（`edit`）走同一条 `branchAndRun`：

1. 读取目标用户条目的完整内容（编辑使用新内容），源会话必须存在文档。
2. 在源会话的分页条目中查找目标条目之前的 predecessor 边界；找不到目标条目抛 `INVALID_PAYLOAD`。
3. 有 predecessor 时 `source.fork(predecessor.id, { ownership: { kind: 'ownerless' } })` 创建新 Conversation；目标条目是首条历史时新建 Conversation，复制源标题文档状态并刷新 `updatedAt`。
4. 同一事务退休源会话的 `KqSessionDoc`；保留的官方历史仍在存储中，fork 时由新 Conversation 的 parent 关系追溯。
5. 在新 Conversation 提交本次运行，返回新的 `sessionId`（新 Conversation 的十进制字符串）与 `runId`；`AgentApplicationService` 切换到新会话，UI 进入新会话视图。旧会话不再出现在目录中。

模型上下文始终由当前 Conversation 的官方分支决定；UI 只渲染官方条目窗口与分页历史，不自行决定模型上下文。

## 浏览器与 Node 存储

- **浏览器**直接使用官方 `IndexedDbStorage`（`@earendil-works/pi-durable/storage/indexeddb`），默认库名 `kq-agent-durable-v2`（可由 `databaseName` 覆盖）。打开后执行一次 `adoptLegacySessions()`，关闭时先关 Harness 再关 storage。浏览器多标签由 SharedWorker 单例保证每个 origin 一份宿主，没有 SharedWorker 时由页面唯一 DedicatedWorker 保证单写者，不使用 Web Locks，也不使用文件系统适配层。
- **Node**使用官方 `openNodeSqliteStorage(databasePath)`，异步工厂 `createNodeRuntimeSessions({ databasePath })` 返回 `{ sessions, storage, close }`；`close()` 关闭 Harness，调用方显式关闭 `storage`（`startNodeAgentHost` 负责两者）。Node 要求 `node >= 26`（`packages/agent-runtime/package.json` engines）。
- 浏览器存储遵循 origin 隔离与配额规则，清除站点数据会删除历史。打开会话取得观察租约，同一会话的最后一个租约释放后宿主才关闭订阅；页面关闭时宿主释放该页全部租约，见 [Agent 宿主架构](agent-host-architecture.md)。

## 兼容与数据边界

- **浏览器旧库**：`kq-agent-durable-v1`（早期 JSONL + IndexedDB 文件系统）与官方 Storage 不兼容；当前代码只打开 `kq-agent-durable-v2`，不读取也不自动迁移 v1。`kq-agent-durable-v2` 与 Node SQLite 由官方 pi-durable 存储迁移继续打开。
- **旧版会话回填**：浏览器与 Node 入口打开存储后调用 `AgentSessionService.adoptLegacySessions()`，为缺少 `KqSessionDoc` 的已发布主分支会话补写 `{ title, updatedAt }`：读取 `kq.session.identity` 旧身份文档（lane 为 `main`、未标记删除）并从最近的分页条目中读取 `kq.session.metadata` 的 `updatedAt`；已有新文档、已删除、`fork:` 分支与无元数据的会话跳过，操作幂等。
- **存储格式迁移**：官方 pi-durable 负责自身记录、文档与 `pi.live` 的版本迁移（当前依赖 `^1.12.0`）；应用层只保留上述 `KqSessionDoc` v1→v2 与旧会话回填。旧 `SessionRepo` SQLite 格式不在支持范围，Node 宿主使用新的数据库文件。
- **当前不提供**：旧版格式的导入入口、文件系统存储适配层、自建会话事务或分支模型。
