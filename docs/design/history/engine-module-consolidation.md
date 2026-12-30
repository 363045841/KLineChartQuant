# engine 一级模块合并：layout / labels / facade / utils（历史记录）

> 状态：历史结构决策记录。Pane 布局、facade 与 utils 的归位仍有效；labels 后来从渲染层进一步独立为 `engine/axisLabels/`。当前通用约定见 [语义化模块布局](../conventions/module-layout-convention.md)。

## 决策

- **Pane 布局归位**：`layout/` 的 Pane 几何实现（`chartPaneLayout`、`Pane`、`paneRatioMath`、`paneGeometry`）迁入 `engine/pane/impl/layout/`，对外通过 `engine/pane/index.ts` 导出 `ChartPaneLayout`、`Pane`、`UpdateLevel`。`Pane` 通过 impl 兄弟文件引用 `paneRenderer.js`，避免 barrel 环；`UpdateLevel` 定义在 `pane/impl/layout/pane.ts`。当前 `engine/layout/` 是后建的布局文档与持久化模块（`types.ts` / `impl/` / `__tests__/`），不承载 Pane 几何。
- **轴标签归位与后续独立**：原 `labels/` 曾迁入 `renderers/impl/labels/`；当前轴标签已独立为 `engine/axisLabels/`（`types.ts` 契约、`impl/` 收集/格式化/测量/布局/绘制、`index.ts` 唯一出口），由渲染帧 `collectAxisLabels` 消费。本记录保留原归位方向，不把 `renderers/impl/labels/` 当现状。
- **Facade 归位**：`facade/` 的图表公共 API 适配层迁入 `engine/chart/facade/`，由 `Chart` 装配使用；当前包含 `chartDrawingFacade`、`chartIndicatorFacade`、`chartPaneFacade`、`chartThemeFacade`、`chartZoomFacade`。其他契约模块通过 `@/engine/chart/facade/...` 引用类型。
- **utils 拆解**：`utils/` 整体消失。轴刻度生成（`axisTicks` / `tickPosition` / `tickCount`）迁入 `scale/impl/axisTicks/`，由 `scale/index.ts` 导出；`zoom` / `chartZoomController` / `visibleBarIndex` / `visiblePriceExtrema` / `klineConfig` 迁入 `viewport/`（沿用平铺导入 `viewport/<file>.js`）；`VisibleRange` 归位 `engine/viewport/viewport.ts`（`pane` 依赖 `viewport` 单向）。
- **已发布子路径保持 key**：`@363045841yyt/klinechart-core/engine/utils/zoom` 与 `.../engine/utils/klineConfig` 的导出 key 不变，目标分别指向 `dist/engine/viewport/zoom.js` 与 `dist/engine/viewport/klineConfig.js`；外部导入路径不构成破坏性变更。
- 合并只移动目录与契约归属，不改变行为、签名或公开导出名；无 barrel 的 `viewport` 继续按文件路径依赖，其余模块外部调用方依赖 `index.ts` / `types.ts`。
