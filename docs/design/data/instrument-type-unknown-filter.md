# instrumentType unknown 不参与取数筛选

`unknown` 只表示数据源尚未完成品种类别归一化，不是可筛选的业务类别。领域模型统一通过 `isFilterableInstrumentType(value)`（`packages/core/src/data/provider/types.ts`）判断某个 `instrumentType` 是否可作为筛选条件；`undefined` 与 `unknown` 同义，都表示“无该筛选条件”。

## 契约

所有把 `instrumentType` 当作筛选条件的调用点必须复用该判定，不得内联判断 `=== 'unknown'`：

- `sourceServes()`（`packages/core/src/data/provider/capability.ts`）：只有可筛选的 `instrumentType` 才参与源级 `SourceCapabilities.instrumentTypes` 匹配；`unknown` 不排除任何源，不当作“不支持”。
- `SourceRouter.resolveInstrument()`（`packages/core/src/data/provider/impl/router.ts`）：向目录搜索透传类型时，仅当可筛选才传 `[instrumentType]`；否则省略类型过滤。候选精确匹配继续复用 `matchesInstrumentFilter()` / `pickExactInstrument()`（`instrumentSearch.ts`）。
- 协议 Provider 的 `catalog.search`（`packages/core/src/data/provider/protocol/impl/provider.ts`）：结果过滤前剔除 `unknown`；集合为空即返回全部目录结果。
- `matchesInstrumentFilter()`：`unknown` 与缺省都不参与交易所/类别过滤中的类别条件。

## 边界

- 已由工具 schema（`KNOWN_INSTRUMENT_TYPES`）限制为已知类别的入口不受影响；协议侧和内部调用仍必须经上述统一判定。
- 数据正确性不变：数据源仍应把品种归一化为正确的已知类别；`unknown` 只表示该事实缺失，不能借筛选规则排除整个来源。
- `SourceRouter` 对已附加品种的命中判定要求来源、代码、交易所（如提供）与类别（如提供）一致；`unknown` 对 `unknown` 命中属于同一来源同一品种，符合预期。

## 验证

- `packages/core/src/data/__tests__/marketDataProviderRegistry.test.ts`：`instrumentType: 'unknown'` 不排除任何已启用源。
- `packages/core/src/data/provider/__tests__/router.test.ts`：源声明不含 `unknown` 时，`unknown` 品种仍能解析并取数。
- `packages/core/src/data/provider/protocol/__tests__/provider.test.ts`：目录搜索携带 `instrumentTypes: ['unknown']` 时按无条件处理。
