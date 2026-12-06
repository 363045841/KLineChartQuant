# K 线历史回放时间切片与无未来函数隔离

历史回放（Bar Replay）把“可见时间前沿”作为 `ChartDataManager` 顶层的只读状态信号 `replayCutoff: ReadonlySignal<number | null>`，而不复制或污染底层行情缓存。

## 核心不变量

1. **底层完整缓存与视图切片分离**：`BarsSeries` 继续持有完整历史与实时流增量；`getRawData()` 直接读取底层完整序列，因此单步推进（`stepReplay`）与倍速回放在已缓存区间内零网络请求完成，退出回放（`setReplayCutoff(null)`）后立即恢复实时末根 K 线。
2. **主图、对比折线与指标时间轴同源截断**：`publishSnapshot` 在 `replayCutoff !== null` 时先将主序列按 `bar.timestamp <= cutoff` 截断（若早于首根则至少保留首根），再通过 `projectIndicatorFeed(selection, displayTimestamps)` 将相同展示时间轴下发给指标投影层；`getComparisonProjection` 亦以截断后的主图序列作为时间基准对齐对比品种，杜绝主副图与对比线泄露未来 K 线。
3. **跨周期保留、跨品种归零**：同一品种（`instrumentKey` 相同）切换 K 线周期时保留当前 `replayCutoff` 时间戳，支持多周期联动复盘；切换至不同品种或清空主品种时自动将 `replayCutoff` 重置为 `null`。
4. **AI Agent 零未来函数（Zero Look-Ahead Bias）**：`createChartController` 为 Agent 装配的 `market` 查询面（`queryBarsWindow` / `queryTimeShare` / `queryTimeShareRange` 与缺省 `now` 时钟）及指标序列读取面（`readSeries`）统一受 `replayCutoff` 裁剪；`ChartAgentController` 在上下文快照中同步标注当前历史回放截断时刻，确保模型推理与回测口径严格一致。
