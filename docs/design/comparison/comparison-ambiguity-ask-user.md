# 对比标的歧义裁决与 Ask Question 工具

本文规定 `comparisons_write` 在多标的命中时的裁决契约与 `ask_user` 的等待/结算语义；写原语实现见 [对比折线](comparison.md)。

## 歧义结果

`ComparisonCommands.create()` 返回判别联合：

- 唯一匹配：写入并返回 `{ status: 'added', comparison }`。
- 多匹配：不写入任何状态，返回 `{ status: 'ambiguous', candidates }`；`comparisons_write` 把它作为成功结果返回给模型，不抛错，因为歧义需要用户操作而不是一次可重试失败。

候选只包含可回传给 `create` 的路由字段：`symbol / exchange / source / instrumentType`，外加展示用 `name`；类别未归一化时省略 `instrumentType`。不返回内部 `id`，因为 `create` 不接受它，候选与入参必须同构才能让模型在澄清后重试。候选过滤由 `matchesInstrumentFilter` 统一持有，`resolveInstrument` 只汇报候选，不挑首项。

## `ask_user` 工具

`packages/agent-runtime/src/tools/ask-user-tool.ts` 用 Pi 原生 park + signal 实现澄清：

- 参数为 `question`、可选 `multiSelect` 与 `options`（每项含唯一 `value`、`label`、可选 `description`）；工具声明 `presentation: 'question'`，返回 `{ status: 'answered', selected, note? }` 或取消时 `{ status: 'cancelled' }`。
- `questionId` 由 `runId:toolCallId` 确定，同时是 Pi signal key 与页面提问 id；工具通过 `context.readSignal` 检查已到达信号，否则发出 `host.request` 并返回 `sleep` 等待信号唤醒，答复经 `Harness.signal()` 投递。运行中止调用工具 `cancel()` 让宿主撤销页面提问（协议事件 `tool.question.required` / `tool.question.resolved`）。
- 一次提问只结算一次：页面待答表与宿主待答调用都以 `questionId` 寻址；作答、用户取消、运行中止与宿主失败都收敛到同一个信号结算。用户取消是正常结果，不是工具失败。
- 宿主把 `ask_user` 提问路由到发起页渲染卡片，并负责回传应答、失败或取消；模型收到 `status: "ambiguous"` 的结果时必须调用 `ask_user`（每个候选一个 option，`value` 使用候选的路由键如 `source|exchange|instrumentType`），禁止猜测或重试；系统提示词在 `provider-openai-compatible/runtime.ts` 中固化这一硬约束。

## 约束与位置

歧义裁决逻辑放在 Core 的 `ComparisonCommands`，UI 层不拦截；core 工具入口由 Agent 与用户共用，避免裁决规则随宿主数量复制。相关实现位于 `packages/core/src/engine/data/comparisonCommands.ts`、`packages/core/src/features/agent/tools/impl/comparisons.ts`、`packages/core/src/features/agent/impl/chartToolDeps.ts`、`packages/agent-runtime/src/tools/ask-user-tool.ts`、`packages/agent-runtime/src/host/impl/agent-host.ts` 与 `packages/vue/src/features/agent/`（提问挂起/应答与卡片）。
