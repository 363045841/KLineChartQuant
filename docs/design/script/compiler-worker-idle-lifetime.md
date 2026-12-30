# 编译产物与编译线程分开管理生命周期

`CompilationHost`（`packages/script/src/worker/compiler/impl/compilerHost.ts`）把已编译源码缓存与 TypeScript 编译线程分开管理：

- **产物缓存按租约引用计数**：缓存键为源码与库列表内容；同一源码+库只编译一次，多个执行脚本共享同一 Promise/产物。`CompilationLease.release()` 幂等；最后一个引用释放时从缓存删除条目并立即终止物理编译线程。
- **线程按需创建**：只有缓存未命中且需要编译时才通过 `createThread` 创建编译线程（浏览器 Web Worker / Node `worker_threads`）。命中有效租约不创建线程。
- **1 秒空闲回收**：全部编译请求完成、待处理队列为空后，延迟 1s 回收线程，用于合并启动注册与连续保存的相邻编译请求；期间有新请求会取消计时并复用线程。在途请求禁止回收。
- **故障与关闭**：线程错误、消息读取失败或 `dispose()` 会拒绝全部在途请求、清空编译缓存并终止线程；已释放线程的迟到事件通过线程身份校验被忽略。线程故障后下一次编译创建新宿主/线程。已安装到执行线程的运行态不依赖编译线程，继续有效。
- 1 秒窗口只用于合并编译突发，不参与指标计算超时、行情版本或任务调度。长时间无编译后的首次新源码需要重新加载编译器；已编译指标的参数与行情重算不需要重新加载。

实现与测试：`packages/script/src/worker/compiler/`、`compiler/__tests__/compilerHost.test.ts`。执行线程上的会话生命周期见 [活跃计算身份拥有脚本执行会话](./active-script-session-lifetime.md)。
