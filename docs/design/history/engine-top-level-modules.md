# engine 顶层 chart 与 pane 拆分（历史记录）

> 状态：历史结构决策记录。chart/pane 模块拆分仍有效；当前模块布局通用约定见 [语义化模块布局](../conventions/module-layout-convention.md)。

## 决策

- `engine/` 根目录原有的 `chart.ts`、`chartContext.ts`、`chartTypes.ts`、`paneIds.ts`、`paneManager.ts`、`paneRenderer.ts`、`subPaneManager.ts` 按职责归入两个语义模块：
  - `engine/chart/`：`types.ts`（`ChartDom` / `ChartOptions` / `Viewport` / `ViewportState` / `KLinePositions` / `IndicatorRole` / `IndicatorInstance` / `SubPaneInfo`）、`index.ts` barrel 与 `impl/`（`Chart`、装配与命令实现）。`IndicatorInstance` / `SubPaneInfo` 属于图表对外状态，归 `chart/`。
  - `engine/pane/`：`types.ts`（`PaneSpec`、`PaneRendererDom`、`PanePatch`、实例命令与布局命令接口、`MAIN_PANE_ID`、`PANE_HEADER_INSET_PX` 等）、`index.ts` barrel 与 `impl/`（PaneManager、PaneRenderer、SubPaneManager、轴与布局实现）。Pane 几何布局后来迁入 `pane/impl/layout/`，见 [engine 一级模块合并](engine-module-consolidation.md)。
- `chartContext.ts` 的 `ChartEventBus` / `ChartEventMap` 无消费者，已删除；`paneIds.ts` 并入 `pane/types.ts`，不再保留独立文件。状态与 Pane 的契约类型从 `pane/types.js` 导入，避免从 `pane/index.ts` barrel 引入实现形成运行时环；需要实现的调用方从 `pane/index.js` 依赖。
- 公开子路径 `@363045841yyt/klinechart-core/engine/chart` 的目标为 `dist/engine/chart/index.js`；这是对直接消费该子路径的宿主的破坏性变更。当前包导出仍保持这一目标。
- 结构拆分不改变运行时行为、函数签名或公开导出名（`Chart`、`PaneManager`、`PaneRenderer`、`SubPaneManager`、`PaneSpec` 等）。
