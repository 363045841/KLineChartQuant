# Agent 图表上下文 SSOT

## 决策

图表上下文的唯一权威来源是 Core StateKernel。`ChartAgentController.context` 以只读 signal 形式投影当前标的、时区、可见范围、范围内的 K 线文本与选中图元；没有有效行情数据时值为 `null`。周期与复权属于主图状态，不进入上下文快照。

服务端 `BarSeries` 和 `TimeShareRange` 返回的 `timezone` 随活动数据快照原子写入 StateKernel。Browser bridge 使用该时区通过 `formatTimestamp` 将选中区间转换为日期字符串后注入 Agent；不得改按浏览器本地时区或市场默认时区格式化。

区间选择工具确认的范围写入 `interactionState.selectedRange`。Agent 上下文仅使用该范围；未选择时不提供范围，保证导出数据、Agent 展示和 Agent 查询使用同一份选择结果。

## 边界

Browser bridge 订阅该 signal，并仅将其格式化为 UI 展示模型。Vue Agent workspace 不在 reducer 中保存或修改图表上下文，因此不能用初始值、事件重放或局部写入覆盖图表状态。

`mode`（`plan | build`）是单次 Agent 运行的权限策略，不属于图表上下文。它在 workspace 中独立保存，并在启动运行时作为 `StartRunInput` 传递，冻结为 `AgentRunPlan.mode`。两种模式共用同一份工具表与系统提示词；plan 只在执行期拒绝写工具（`PLAN_MODE_READ_ONLY`）。同一份模式快照同时驱动执行期 gate 与模型可见的 Pi 原生 `PromptSection`（key `mode`，渲染为 `<mode>...</mode>`）：内容变化时 Pi 只向历史追加一条最小 `pi.system` 条目，工具声明与 `<instructions>` 前缀保持不变。

图表上下文本身是每轮易变数据，由 Pi 的 `GenerationHooks.beforeRequest` 在每次模型请求前临时注入当前用户消息，只作用于本次请求，不写入会话历史；运行模式由 Pi `PromptSection` 承载；系统提示词只保留稳定规则，避免切换品种、拖动视口或切换模式时打穿前缀缓存。

## 后果

标的切换、周期切换、数据重载和视口变化都会经 StateKernel 自动重新计算，并通过 signal 触发界面更新。跨宿主实现 bridge 时必须订阅该只读投影，不能重新维护 `ChartContextView` 的可写副本。
