# Agent 会话桥接：官方条目直出

## 决策

UI 渲染的唯一数据源是 Pi 的官方会话记录：

- `Conversation.watch()` 推送 `ConversationView`，客户端用官方 `ConversationTranscript` 累积成 `TranscriptView`（`items` 含更早/缺失占位）。
- 会话内容直接来自官方条目流，UI 按官方顺序渲染。
- 工具调用、工具结果、思考与正文的位置由官方 `AssistantMessage.content` 块顺序决定；一条 `toolCall` 的工具卡就渲染在该块位置。
- 用户消息直接渲染模型消息 `content` 中的文本与图片 part；`kq.user` 不另存展示字段，编辑与重试从同一份内容恢复。
- 运行模式由会话扩展的 Pi `PromptSection`（key `mode`）随每次运行渲染；模式切换只追加最小 `pi.system` section 更新，工具表与系统提示词不随模式变化。
- 易变上下文由扩展的 Pi `GenerationHooks.beforeRequest` 在每次请求前临时注入，不写入会话历史；`ask_user` 使用 Pi 原生 `Tool Park` 挂起等待，答复经 `Harness.signal()` 投递并唤醒工具。

## 数据形状

```ts
interface AgentTranscriptView {
  conversation: ConversationRecord   // 官方会话记录，含 parent 分支来源
  items: TranscriptItem[]            // 官方条目窗口 + 客户端已加载历史
  docs: Record<string, JsonObject>   // pi.live / pi.usage / pi.agent …
  title: string                      // 来自 KQ 会话文档
}
```

Workspace 事件当前只有五类：`session.changed`、`session.closed`、`sessions.changed`、`tool.question.required`、`tool.question.resolved`。

## 保留的自研

| 职责 | 原因 |
| --- | --- |
| `KqSessionDoc`（标题状态、最近活动时间） | Pi 不维护会话目录元数据；文档 fork 语义 `current` 让分支继承标题；自动标题生成见 [会话标题](./agent-session-title.md) |
| `AgentSessionService.startRun/cancel/retry/edit` | 把用户动作映射到官方 `submit`、`abort`、`fork`；用户内容在提交前完成图片适配 |
| 用户内容草稿与模型能力页 | 输入框与消息编辑共用有序内容 part 模型、图片文件校验、数量上限与展示/编辑组件；模型能力页显式声明输入模态，勾选即时写回宿主，避免依赖 Provider 目录猜测 |
| 运行计划工厂（模型、工具、系统提示词、运行模式） | 宿主必须提供图表工具、Provider 凭据、上下文注入与当前模式 section |
| 提问路由与卡片生命周期 | `ask_user` 的等待由 Pi 原生 park 承担，宿主只把提问路由到发起页并在取消时撤销卡片 |

## 删除的层

- `kq.run.started` / `kq.run.terminal` 自定义运行记录：运行状态由官方 `Submission` 与 `pi.live.runFailure` 表达。
- `conversation-projection` 的合成逻辑与 `hostFailures` 映射移除，运行状态由官方 `Submission` 与 `pi.live.runFailure` 唯一表达。
- UI 侧 `useAgentTimeline` 排序与 `displayConversation` 合并：顺序与内容都由官方条目流给出。
- `pi-run-driver` 事件投影驱动与增量事件契约（`tool.started`、`assistant.*.delta`）：`pi.live` 已提供流式窗口。
- `security/redaction`：脱敏不在本版本范围内，删除后 prompt 与工具结果原样落盘。

## 运行失败与继续

- 失败只来自官方 `pi.live.runFailure`（`reason: RunFailureReason` + 可选 `detail`）。UI 直接按其原因渲染，不把它翻译成自定义错误码，也不把它塞进条目流：官方 `TranscriptItem` 只有 `entry / gap / earlier`，运行失败本来就不是条目。
- 是否打扰用户由原因决定：`aborted`（用户主动中止）与 `reset`（官方在 post-tools 边界自动续跑）不展示；其余原因给出本地化标题，`detail` 原文展示。
- 恢复动作也按原因给出：`no_model` 打开模型设置；上下文仍欠答案的原因（`model_error` / `interrupted` / `restart_limit` / `turn_limit`）调用官方 `continue`（`Conversation.submit({ type: 'continue' })`），不追加用户消息、不创建分支。
- 「重新生成」仍是官方 `fork` + 重发原文，与 `continue` 是两条不同的路径。

## 分页

`Conversation.watch()` 只给最近一页（默认 50）。更早历史由 `ConversationTranscript.loadEarlier()` 通过官方 `Conversation.entries()` 分页补齐；缺失区间显示为 `gap` 占位，点击调用 `fillGap()`。UI 只渲染官方分页结果。

## 兼容已发布数据

已发布版本把会话标题写在 `kq.session.identity` 文档、最近活动时间写在 `kq.session.metadata` entry 里，没有新的 `kq.session` 文档。浏览器与 Node 入口在打开存储后调用一次 `AgentSessionService.adoptLegacySessions()`：

- 仅为缺少 `kq.session` 的主分支会话回填 `{ title: { kind: 'manual', text }, updatedAt }`；
- 跳过已删除会话、旧分支（`fork:` lane）和没有元数据的会话；
- 幂等：已有新文档时跳过写入。

数据库名保持 `kq-agent-durable-v2`，不搬库；存储格式由官方 Pi 在原地迁移（1.12.0 的 SQLite schema v3 与 `pi.live` v4）。旧条目（`pi.user` / `pi.assistant` / `pi.tool-result`）与旧工具 details 形状不变，回填后可直接渲染；`kq.*` 自定义 entry 由渲染层忽略。

## 代价

UI 渲染直接依赖 Pi 的条目字段（`pi.user`、`pi.assistant`、`pi.tool-result`、`content` 块）。Pi 升级条目形状时，渲染层需要同步；这是有意选择，换取单一事实源与零重排。
