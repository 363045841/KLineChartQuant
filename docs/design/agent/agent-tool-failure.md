# Agent 工具失败边界

## 背景

工具失败一度由页面侧 `ChartToolHost` 局部投影：只识别 `ToolInputValidationError` 与 `KLineChartError`，其他异常返回 `null` 后重新抛出；运行时宿主层也没有兜底。工具内部出现普通 `Error` 或传输/RPC 异常时，会升级成运行级失败而不是模型可见的工具失败结果，模型无法根据结果修正下一轮调用。

同时失败信封正文使用 `error` 键、结果使用 `failure` 字段，同一概念出现两个名字。

## 决策

1. **失败信封唯一**：`toolFailureResult(failure: AgentErrorView)` 生成 `{"success":false,"failure":…,"stateChanged":false}`；正文、summary 与 `RuntimeToolResult.failure` 来自同一份视图，字段统一叫 `failure`。
2. **分类唯一**：`agent-runtime/src/tools/failure.ts` 提供 `toolFailureView(error)` 处理运行时错误、已序列化错误视图与未知异常；未知协议码在校验后收敛为 `INTERNAL_ERROR`。页面侧领域错误映射在 `toAgentErrorView` 收口后回落到同一函数，不重复实现未知异常分支。
   - 工具输入错误 → core `INVALID_ARGUMENTS`，可修正重试；
   - 领域错误 → 保留错误码、details 与恢复提示；
   - 运行时错误/序列化视图 → 保留 code、message、retryable、recommendedAction；details 仅由领域错误映射携带；
   - 未知异常（含非 Error 值）→ `INTERNAL_ERROR`，`retryable:false`，提示不要原样重试。
3. **执行边界兜底**：`withToolFailureBoundary` 包裹运行时组装出的全部工具，`ChartToolHost` 也做页面侧兜底；除取消（aborted / AbortError）继续外抛外，任何工具调用失败都返回失败信封。
4. **错误码具名且单一来源**：core `errors.ts` 统一拥有 `KLineChartErrorCode`、`GENERIC_ERROR_CODES.INVALID_ARGUMENTS`、`AGENT_RUNTIME_ERROR_CODES` 与 `AGENT_TOOL_ERROR_CODES`；`AgentErrorViewCode` 是这三类的稳定并集，runtime 直接从 core 复用并重导出，不再在 runtime 复制码表或散落 `INTERNAL_ERROR` 字面量。

## 后果

- 模型在工具参数错误、领域校验错误、内部异常时都能读到结构化失败结果，可决定修正重试或向用户报告。
- 取消仍按控制流处理，不被伪装成工具失败。
- 直接调用单只工具实现仍可能抛出未知异常；通过运行时组装执行时由边界保证模型可见结果。
