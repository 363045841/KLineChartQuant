# 品种契约只保留 instrument

## 契约

`SymbolSpec`（`packages/core/src/data/symbolSpec.ts`）只保留统一品种模型与会话级选择：

```ts
interface SymbolSpec {
  instrument: InstrumentDescriptor
  period?: string
  adjust?: string
  startDate?: string
  endDate?: string
  incremental?: boolean
}
```

不再存在 `id` / `symbol` / `market` / `exchange` / `source` / `params` 等扁平品种字段，也不存在 `spec.instrument?.x ?? spec.x` 形式的逐字段回退。

## 身份与数据层

- `symbolSpecIdentityKey(spec)` 固定为 `instrument:<source>:<id>`（`packages/core/src/engine/data/symbolIdentity.ts`）；`symbolInstrumentIdentityKey(source, id)` 供布局引用与已解析品种共用。
- 目录条目另用 `symbolInfoIdentityKey(info)`：有稳定 ID 时仍为 `instrument:<source>:<id>`，无 ID 时才回退到 `[source, market, exchange, symbol, params]` 的规范化键。
- 取数层请求字段全部取自 `instrument`；`sourceFromSpec` 直接返回 `instrument.source`。
- 品种选择携带已解析来源，图表直接订阅对应序列；历史查询仍可委托 `SourceRouter` 自动选源。
- 市场会话解析 `resolveSymbolMarketSession({ marketModelId?, exchange?, symbol? }, registry)` 优先 `marketModelId`，缺省回退 `exchange`；两者都缺时抛错。

## 持久化与界面

- 持久化边界守卫 `isSymbolSpec` / `isInstrumentDescriptor` 位于 `packages/core/src/data/symbolSpecGuard.ts`；布局恢复与工作区标签恢复遇到不含完整 `instrument` 的旧形状按“无品种”处理，不抛错。
- 布局文档与工作区标签只保存新的 `SymbolSpec` 形状，不迁移旧扁平字段。
- 界面层 `toSymbolSpec(instrument, selection)` 只装配 `instrument` 与图表级字段；`setPrimaryMarket` 是主品种写入入口。周期、复权、日期边界与 `incremental` 属于图表选择，不进入 `instrument`。
- 对比品种只保存 `instrument`（与主图共享周期/复权），不按代码去重不同品种。
