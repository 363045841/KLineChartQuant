# Script Library 与序列计算

## 运行时后端

脚本在 Script Worker 的隔离线程中执行，有两种后端共享同一编译转换、运行库源码、Plot 契约与执行会话协议：

- 不可信脚本使用嵌入式 QuickJS，设置时间（默认 10s）、内存与栈上限；失控脚本抛错而不是挂住线程。
- 可信脚本使用浏览器原生 `Function` 工厂在局部 `globalThis` 作用域执行；它不是安全沙箱，也没有 QuickJS 的内存限制/超时中断，死循环需终止 Worker。可信状态由宿主在 prepare/update 时传入，并随文档持久化。
- 一个已安装脚本会话拥有自己的 VM/作用域与运行态；顶层代码执行一次，`onBar` 随行情逐根调用，跨 bar 状态在会话内保留直到重置/释放。参数、品种或历史修正等变化由会话重建运行态；同一时间戳的实时更新通过检查点回滚复用（见 [增量执行](./script-incremental-changes.md)）。

## 序列契约

OHLCV 与 `time` 是只读 `Series`：`[0]` 当前值，`[1]` 上一根；历史不足返回 `NaN`，负数与非整数偏移抛错。序列由宿主游标驱动，脚本只能看到当前及更早行情，不能访问未来。`derive(key, compute)` 创建按绝对 bar 下标惰性缓存结果的派生序列，读取任意偏移时按需补齐且不重算已完成下标。

## 内置库

库是加载进同一运行时的 JavaScript 源码，统一走 `defineLibrary(name, members, state?)` / `importLibrary(name)` 协议：

1. **类型目录**：`LibraryModules` 声明合并（`contracts/library.ts`）由宿主/内置类型文件补充，编辑器与编译器共用。
2. **源码**：每个库源码通过 `defineLibrary` 注册；`libraryPrelude` 在一个上下文内维护库表，`defineLibrary` 校验名称不与已有全局冲突并绑定只读全局，`importLibrary` 取回同名库。
3. **清单**：`quickjs/impl/builtinLibraries.ts` 是显式 manifest，当前内置库为 `ta` 与 `volumeProfile`；构建时生成其执行源码与带类型原始展示源码（见 [运行时源码生成](./script-runtime-source-generation.md)）。

### ta 窗口族

`ta` 是脚本唯一技术分析入口，公开类型在 `packages/script/src/Library/types.ts`（`TechnicalAnalysisLibrary`），实现通过 `satisfies` 绑定并在编译期校验签名。提供窗口族 `sma` / `sum` / `highest` / `lowest` / `stddev` / `highestBars` / `lowestBars`、均线族 `ema` / `wma` / `vwma` / `rma` / `alma` / `hma` 等、振荡族 `rsi` / `mom` / `roc` 等，以及返回 boolean 的 `crossover` / `crossunder` / `rising` / `falling` 与 `change`。

- 完整窗口之前返回 `NaN`；EMA 从 SMA 初始化；RSI 使用 Wilder 平滑，窗口内无下跌（含平盘）返回 100；`stddev` 为总体标准差（除以 length）；`roc` 在基准为 0 时返回 `NaN`。
- 派生序列按当前 bar 索引惰性计算并缓存；同一轮运行内相同输入与算法复用同一实例，`onBar` 中逐 bar 重新调用 `ta.*` 不重算历史，条件分支中首次调用仍可读取完整历史。
- 滑动窗口由 `runtime/rolling.ts` 统一维护：窗口推进、过期样本移除、补偿求和、可增删 Welford 标准差、单调队列极值；整轮执行摊销 O(N)，窗口状态 O(L)。跳读迭代补齐历史，回滚到更早 bar 时重建窗口避免沿用未来状态。详见 [TA 滑动窗口](./ta-rolling-windows.md)。

### 用户库

用户库与内置库走同一机制：在脚本工作区创建库文件（`defineLibrary('userMath', { double })`）或通过 `createScriptService([{ name, source }], options)` 注入宿主库；脚本里可直接访问同名全局或 `importLibrary('userMath')`。库可以声明第三个参数 `{ checkpoint(), rollback(state) }` 参与会话回滚；未提供时其顶层状态不进入检查点。跨脚本引用在保存/恢复时校验库存在与类型成员，删除仍被引用的库被拒绝。

## 执行边界

QuickJS 对脚本与用户库统一隔离；可信原生执行不构成安全沙箱。跨品种、跨周期数据由宿主 `request.*` 提供，引擎不提供模块加载器或任意网络访问。
