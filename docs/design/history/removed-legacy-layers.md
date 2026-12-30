# 遗留取数与 Agent 桥接层的移除

> 状态：历史决策记录。以下层已删除，仅用于解释旧名称与迁移背景；当前架构见 [运行所有权](../architecture/runtime-ownership.md)、[Agent 图表上下文](../agent/agent-chart-context-ssot.md)、[Agent 行情 API](../agent/agent-market-data-apis.md) 与 [行情数据服务](../data/market-data-service.md)。

## 移除 ai-runtime 与 MCP 桥接层

旧 `@363045841yyt/klinechart-ai-runtime` 包及 core 中的 `features/mcp` WebSocket 桥接已删除。

图表不再维护第二份状态副本：图表工具是 `packages/core/src/features/agent/tools/` 的纯数据定义，由 `createChartToolCatalog` 组装，Agent 运行时在 `packages/agent-runtime/src/` 中适配为宿主的运行时工具定义，直接调用图表内核命令；不需要 MCP 中间层或 DSL。Agent 编排统一交给 `@363045841yyt/klinechart-agent-runtime`。

## 移除旧 Fetcher 兼容层

图表运行时只通过 `MarketDataService`、`MarketDataProvider` 与 `SourceRouter` 取数。旧 `DataFetcher` / registry / router / Legacy Adapter 已删除，避免两套契约并存。

图表与 Agent 都通过 `MarketDataCache` 查询结构化领域结果。`DataBuffer` 和 `TimeShareBuffer` 只投影查询结果，不再接受 fetcher、游标页结果或来源迁移回调；行情统一经 Provider 加载。序列查询与缓存归属见 `packages/core/src/data/buffer/impl/seriesRepository.ts` 与 [架构概览](../../architecture/architecture.md)。

## 移除 legacy Marker 系统

旧 Marker 层（`engine/marker/`、`renderers/customMarkers.ts`、`state/markerState.ts`、`chart/impl/facade/chartMarkerFacade.ts`、`controller/markerInteraction.ts`）已整层删除。它是 StateKernel / Scene 重构之前留下的实现，绘制与命中自成一套，且与 Plot 管线职责重叠。

- 自定义标记的绘制、命中与 tooltip 一并移除：`customMarkers` Vue prop、`#marker-tooltip` 插槽、`MarkerTooltip.vue`、`updateCustomMarkers` / `clearCustomMarkers` controller 方法、`MarkerEntity` / `CustomMarkerEntity` 类型导出，以及 core 的 `./engine/marker/registry` 子路径导出全部删除。
- 量价关系标记（`settings.showVolumePriceMarkers`）连绘制一起移除：删除 `foundation/utils/volumePrice.ts`、`foundation/types/volumePrice.ts`、candle Layer 中的三角形几何与登记逻辑、`volumePrice` 颜色 Token（`dtcg/scheme/*.tokens.json` 及其生成物）与该设置项。
- `InteractionSnapshot` 不再含 `hoveredMarkerData` / `hoveredCustomMarker`；悬停命中链路收敛为 边界 → pane 分隔器 → K 线 bar → 十字线定位 → candle → tooltip。
- 形状类绘图不再由 Marker 承担：Pine 语义的 `plotshape` 由通用 Plot 管线原生实现（契约在 `packages/plot-contracts`，投影与绘制在 `engine/plots/`），不使用 Marker 的旧路径。
