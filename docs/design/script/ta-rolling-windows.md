# TA 滑动窗口

`ta.*` 是脚本唯一的技术分析入口。公开类型位于 `packages/script/src/Library/types.ts`（`TechnicalAnalysisLibrary`），实现位于 VM 运行时 `packages/script/src/quickjs/runtime/ta.ts` 与 `rolling.ts`；脚本不自行维护窗口或累计器。

## 窗口协议

- `runtime/rolling.ts` 的 `__rollingSeries(key, source, length, create)` 统一负责窗口推进、过期样本移除和派生缓存：返回值是惰性 `Series`，按绝对 bar 下标计算并缓存；同一输入、算法与长度在整轮运行内复用同一实例。
- 窗口状态只保留 O(L) 样本与聚合器，历史结果复用派生序列的 O(N) 缓存；每个样本推进/移除各处理常数次，整轮为摊销 O(N)。
- 首次跳读或回读通过迭代补齐尚未处理的下标，补齐调用深度恒定，不随历史长度增长；历史回滚导致目标下标早于已处理位置时重建窗口，避免沿用未来样本。
- 聚合器：求和/SMA 使用补偿累计（`__RollingTotal`）；WMA 维护总权重与加权和并在移窗时递减旧权重；VWMA 复用价格乘成交量与成交量滚动求和；总体标准差使用可增删的 Welford 统计量（除以 `length`）；最高/最低值、最高/最低偏移使用单调队列，并列极值判给更早一根。
- 语义边界：完整窗口前返回 `NaN`；`NaN`/`Infinity` 按各聚合器语义处理（无效样本移出后恢复计算）；VWMA 的窗口成交量和 `<= 0` 时留空；`roc` 基准为 0 返回 `NaN`；EMA 以 SMA 初始化，RSI 使用 Wilder 平滑且窗口内无下跌返回 100。

## 验证

测试对照独立整窗参考实现覆盖跳读、回读、重复读取、周期 1 与无效值恢复，并以实际行情读取次数约束窗口行为，不只依赖耗时断言。位置：`packages/script/src/quickjs/__tests__/taWindows.test.ts`、`taPrimitives.test.ts`、`taMaxsum.test.ts`。
