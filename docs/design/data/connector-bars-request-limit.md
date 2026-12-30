# Connector K 线单页请求上限

调用方的历史目标根数与连接器单次 HTTP 请求上限是两个独立事实。连接器可以单次只返回更少根数，请求端必须在发请求前把 `limit` 收敛到声明上限，否则会得到确定性的拒绝。

## 契约

- `BarCapability.maxBarsPerRequest?: number` 同时存在于源级 `SourceCapabilities.bars` 与品种级 `InstrumentCapabilities.bars`（协议 Schema 生成物 `packages/core/src/data/provider/protocol/generated.ts`，领域契约 `packages/core/src/data/provider/types.ts`）。
- `barsLimit(view)`（`packages/core/src/data/provider/capability.ts`）对源级与品种级声明取更严的下限；两侧都未声明时返回 `undefined`。
- 协议 Provider 在发请求前按 `Math.min(query.limit, barsLimit(...))` 组装单页请求（`packages/core/src/data/provider/protocol/impl/provider.ts`）。未声明上限的 Provider 保持调用方传入的 `limit`。
- 前端不保存任何连接器特定的数字上限；连接器从同一份请求校验常量派生能力声明，保证声明与校验一致。
- 该上限只影响单页请求大小。历史目标由调用方按 `beforeTimestamp` 游标继续翻页，时间戳游标、取消、排序、`olderData`/耗尽语义与加载状态不变；不存在第二套批量加载循环。
- 已保存的旧品种快照没有 `maxBarsPerRequest` 时仍按源级声明与调用方请求工作，不会因为缺少字段而失败。
- 协议 Provider 的周期声明与上限在映射时经生成守卫校验，周期由 `parseKLinePeriod` 归一化后进入能力领域模型。

## 验证

- `packages/core/src/data/provider/protocol/__tests__/provider.test.ts`：单页请求按源/品种更严上限截断、未声明上限、刷新声明、游标与取消参数透传。
- 增量历史加载回归使用真实协议 Provider 与较小的 `maxBarsPerRequest`，验证多页游标、排他上界、有序数据与 `exhausted` 终止。
