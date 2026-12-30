# 活跃计算身份拥有脚本执行会话

## 所有权

- **编译句柄与执行句柄分离**：`script-chart` 的 `executor.compile()` 用独立句柄在编译宿主上校验/读取声明；`createDefinition()` 为每个活动计算身份创建一个 `createCompute` 闭包，闭包内分配独立执行句柄。目录定义本身不持有运行态，定义更新时旧句柄立即释放。
- **按需安装运行态**：执行句柄的首次 `run` 才向 Worker 池 `prepare`，Worker 侧 `prepare` 只读取定义并立即释放临时运行态，不建立会话；首次计算/请求求值前才 `install` 建立独占会话。同一脚本在 `prepare` 成功后替换旧记录并释放旧编译租约。
- **独立会话**：同一参数身份可在 core 计算层去重，但不同图表/计算身份的 `createCompute` 闭包与执行句柄互不共享可变会话；直接 `compute` 调用使用临时会话并在结束后释放。
- **释放**：core 计算 Hub 在身份离开活动计划、定义被替换或销毁时调用计算器的 `dispose()`；`script-chart` 的 `release()` 删除执行句柄、请求快照并通知池 `release(handle)`，释放编译租约并删除 Worker 会话。池 `release` 同时取消该句柄的排队/执行中任务。脚本服务 `dispose()` 释放全部句柄并销毁线程池与编译宿主。
- **线程归属**：池按脚本注册项记录其所在槽位；同一脚本后续任务固定到该槽位以保持运行态连续。线程或协议故障时重置槽位、清除归属，下一次运行重新安装会话。空闲槽位的 Worker 保留在线程池中直到槽位重置或池销毁。

## 约束

- Worker 的 `sessions: Map<id, ScriptSession>` 只由 `install`/`release` 和线程销毁管理；每个会话独占 `ScriptInputState`（主序列与跨周期快照），会话释放时一起丢弃。
- 目录注册不因声明读取而常驻全部内置脚本的 VM/原生运行态；只有进入活动计算计划并实际执行的计算身份才占用执行会话。
- Worker 线程与编译线程生命周期独立：编译线程由 `CompilationHost` 管理（见 [编译线程与产物生命周期](./compiler-worker-idle-lifetime.md)），执行线程由 `ScriptWorkerPool` 管理。
