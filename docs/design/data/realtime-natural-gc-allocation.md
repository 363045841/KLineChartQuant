# 实时增量执行与检查点

实时更新与历史分页共用同一脚本执行会话。会话只在可证明安全时复用运行态，其余情况重建；检查点只恢复显式纳入协议的运行状态。

## 复用判定

数据层把变化描述为 `ComputeChange`（`append` / `update` / `replace` / `reset`），执行会话按变化决定入口（`packages/script/src/execution/session/impl/createScriptExecutionSession.ts`）：

- `reset` 或 `replace`：销毁并重建主运行时与全部 Request 运行时，从下标 0 整段重放，绘图增量按 reset 输出。
- `append`：
  - 已有可用回滚点且运行时未重建：从 `change.start` 继续追加执行。
  - 运行时刚重建（首次运行、参数或品种变化、上次失败后 `dirty`）：即使输入是 append 也从 0 整段重放，并让消费端整体替换输出，避免依赖逐 bar 累积状态的库从尾部开始。
- `update`：仅当 `change.start` 等于末根下标且存在回滚点时，回滚到末根之前的检查点并重算末根；更早位置的历史修正重建并整段重放。
- 参数变化、品种变化或上一轮运行抛错（`dirty`）时下一次运行先重建。
- Request（跨品种/跨周期）使用独立运行态与对齐器：`append` 从追加点继续；仅末根 `update` 回滚并重算末根；其余变化销毁目标运行态并从 0 重算，再由对齐器从受影响的尾部主图 bar 更新。
- 脚本层 `prepareScriptMarketData` 按目标序列比较相邻快照：仅追加或等长尾部更新描述为增量，长度缩短或更早位置变化降级为 `reset`。

检查点（`createScriptExecutionSession`、`nativeRuntime.ts`、`runQuickJSModule.ts`）包含：派生序列缓存下标、绘图对象身份与序列号、库检查点、`state()` 登记的状态对象。回滚原地恢复状态对象引用，并撤销检查点之后的绘图与派生缓存；库可以在完成期提交包含已完成绘图的新检查点。

## 状态登记

- 跨 bar 可变状态必须通过 `state(initial)` 登记；只接受数字、字符串、布尔、`null`、数组与普通对象，运行时按根快照并在回滚时原地恢复。冻结对象（例如绘图引用）按叶子替换。
- 顶层 `let`/`var` 不在检查点协议内，不会被回滚；需要参与增量复用的可变状态必须放入 `state()` 或声明了 `checkpoint`/`rollback` 的库。
- 内置有状态脚本与有状态库已使用 `state()` / 库状态协议；无状态或只依赖派生序列的脚本无需登记。

## 实现位置

- 会话与变更分派：`packages/script/src/execution/session/impl/createScriptExecutionSession.ts`
- 状态与库检查点：`packages/script/src/quickjs/runtime/state.ts`、`library.ts`
- 原生运行时检查点：`packages/script/src/execution/session/impl/nativeRuntime.ts`
- QuickJS 运行时检查点：`packages/script/src/quickjs/impl/runQuickJSModule.ts`
- 跨线程传输：见 [Worker 数据所有权与二进制通信](./worker-data-transport.md)
