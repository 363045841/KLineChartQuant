# Script Worker 接入

脚本源码的编译、声明读取与行情计算由 Script 包的 Worker 体系执行；`script-chart` 只保存文档、管理编译句柄并注册返回 Promise/Promise 兼容定义的计算入口，不在主线程创建 QuickJS 或执行用户脚本。

## 线程与编译

- `ScriptWorkerPool` 持有固定数量的执行线程与一个编译宿主 `CompilationHost`。编译在独立编译器线程（浏览器 Web Worker / Node `worker_threads`）运行，按源码+库内容复用编译产物租约；没有新编译请求时线程空闲 1s 后回收，再次命中缓存或新源码按需创建。
- 执行线程按需创建，线程内为每个脚本维护运行记录（编译租约、`trusted`、`installed`、`applied`、上轮系列与绘图）。`prepare` 只请求并校验声明、立即释放临时运行态；首次 `run`/`requests` 前才发送 `install` 安装会话。同 ID 再次 `prepare` 成功替换旧定义并释放旧租约；`release` 删除会话并释放租约。
- `run` 接收 `ScriptRunInput`（行情、`ComputeChange`、参数、可选 Request 上下文/实时帧、取消信号）；Worker 通过数值块与 transfer list 传输输入输出，返回 `IndicatorSeries`（含绘图增量）、警报事件与参考线绑定。`requests` 求值跨周期请求计划，网络读取始终由宿主完成。
- 线程/消息故障使用 `ScriptThreadFailure`，协议不变量破坏使用 `ScriptWorkerProtocolError`：池终止并重置对应槽位，丢失脚本归属，下一次任务重新安装；脚本执行异常作为普通错误回传并保留会话、清空 `applied`。取消返回 `AbortError` 并重置槽位。

## 计算接入

- 通用 `Plot` 计算端口允许返回 Promise；core 计算 Hub 统一等待，沿用请求版本/定义身份门控与结果缓存，同一身份参数与行情版本复用计算器，不新增脚本专用调度器。
- `createPlotIndicatorDefinition` 绑定 `createCompute`（有状态独立会话）与无状态 `compute`；`script-chart` 的 `createDefinition` 为 `createCompute` 分配独立执行句柄，首次计算才向池 `prepare`，同一身份的更新替换旧句柄并释放旧执行句柄，最后一个消费者释放或 `ScriptService.dispose()` 时调用 `dispose` 终止线程池。
- 每次编译使用独立编译句柄；持久化与定义注册成功前不发布新定义，失败释放临时句柄；成功替换后释放旧定义句柄。
- Worker 失败直接报错并重置槽位，不切换到主线程执行。

## 信任与执行后端

- 信任标记由宿主在 `prepare`/`update` 传入并随定义绑定编译句柄；可信脚本在 Worker 内由原生 `Function` 工厂执行（跳过 QuickJS），不可信脚本加载 QuickJS。保存时切换信任会生成新句柄并重新安装运行态。
- 内置脚本默认可信；可信库是脚本可信的前提（引用的库未信任时 `scriptExecutor.compile` 将有效信任降为 false）。
- 两种后端共享编译转换、运行库源码和绘图/请求契约，每次计算各自创建独立运行态。原生后端的 `globalThis` 作用域隔离库与行情入口，但不是安全沙箱；原生执行不受 QuickJS 内存限制和超时中断保护，死循环需终止 Worker。
- 浏览器组合根 `createBrowserScriptService` 用 Web Worker 工厂与 CPU 核数减一的池大小；服务端 `composeScripts` 用 `worker_threads` 与配置线程数；都传给同一 `createScriptWorkerPool`。
