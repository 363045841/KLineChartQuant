# 会话标题：派生自动标题与标题总结模型

本文规定宿主侧会话标题状态、自动标题生成与标题总结模型设置。Pi（`pi-durable`）不维护会话标题与目录元数据，标题状态由 `KqSessionDoc` 持有；标题总结模型在「智能体 → 会话」设置页显式选择。

## 标题状态与规则

`KqSessionDoc`（kind `kq.session`，version 2，`fork: 'current'`）保存显式标题状态：

```ts
type KqSessionTitle =
  | { kind: 'untitled' }
  | { kind: 'auto'; text: string }
  | { kind: 'manual'; text: string }
```

- 创建会话写入 `untitled`，目录投影显示 `New session`；v1 文档迁移时把字符串标题转换为 `manual`，避免覆盖已发布用户数据。
- 首次 `startRun` 与官方运行入队在同一个事务提交中原子完成：会话仍为 `untitled` 时取首条用户输入首个非空行、压缩空白并截断到 40 个 Unicode 码点，写入 `{ kind: 'auto', text }` 作为派生自动标题；纯空白输入保持 `untitled`；入队失败（如会话忙）时标题写入一并回滚。
- 手动 `rename` 一律写入 `manual`，从此不再被自动标题覆盖。
- 分支重跑/编辑复制完整标题状态；分支不重新触发生成。

## 后台生成

- 只有首次运行由 `untitled` 物化出派生标题时，`startRun` 才返回 `titleGeneration`（派生标题与「等待运行结算并读取首个助手回答正文」的 Promise）。`AgentApplicationService.startRun` 借此在后台执行一次标题生成，不阻塞运行。
- 运行未正常作答（`unanswered`、中止或失败）、没有助手文本、模型返回不可用内容或调用失败时，保留派生自动标题，不重试、不换模型。
- 生成成功后在事务内比较标题状态：只有仍为 `auto` 且文本等于生成开始时的派生标题才替换，并刷新 `updatedAt`、广播 `sessions.changed`；手动重命名、删除或分支退休后的结果被丢弃，不产生影子状态。
- 输入为第一轮对话：首条用户消息与首个助手回答文本各截断到 1500 字符，封装为待命名文本；系统提示词要求只输出标题（英文 2–6 词 / 中文 8–20 字，跟随用户语言，无引号、Markdown、末尾标点）。模型输出取首个非空行、去掉成对引号与 `Title:` 前缀、限制 60 个码点。
- 调用参数固定 `temperature: 0.2`、`maxTokens: 256`；不传 `reasoning`，由 Pi 默认 `off` 并按模型能力收敛到最低可用档位。

## 标题总结模型设置

- `AgentSettingsDocument` 保存非可选的标题模型偏好 `titleModelPreference: TitleModelSelection`：

```ts
type TitleModelSelection =
  | { kind: 'session' }
  | { kind: 'fixed'; providerId: string; modelId: string }
```

- `session` 即下拉框里的「跟随运行模型」，「跟随运行模型」本身是有效选择，不是隐式兜底。`fixed` 偏好只保存目标标识；有效标题模型由共享派生函数 `resolveTitleModelPreference` 解析：目标 Provider 与模型当前可用时使用固定模型，否则有效值回退为 `session`，不修改存储偏好，也不拒绝停用、删除或刷新目录等无关操作；目标恢复可用后固定偏好自动重新生效。
- `ProviderSnapshot` 的 `titleModel` 是派生后的有效值，页面只消费快照；`selectTitleModel` 命令入口校验用户本次提交的固定目标当前可用，非法选择显式失败。
- 「智能体」设置组新增 `agent-session`「会话」页，标题总结模型下拉框复用输入框的跨 Provider 模型池投影（排除停用的 Provider 与模型，按 Provider 分组），并置顶「跟随运行模型」选项。
- 生成时：有效选择为 `session` 时使用首次运行计划冻结的模型与流参数；为 `fixed` 时用共享派生函数解析目标并投影该 Provider 连接、模型与自有 API Key，经 `OpenAiCompatibleRuntimeSupport.completeText` 发起单次补全。两条路径共用标题文本规则与清洗逻辑。

## 失败与不变式

- 设置文档只存标题模型偏好；解析只校验形状，不校验目标当前可用。有效标题模型、可用性与运行时投影全部来自 `contracts/provider.ts` 的共享派生规则，消费层只展示快照。
- 自动标题是后台辅助结果，失败只保留派生标题并通过宿主日志记录 `session.title.failed`；不影响正常运行、目录和会话内容。
