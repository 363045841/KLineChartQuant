# 测试替身收敛到共享夹具

测试替身、领域对象与跨用例构造由所属域的 `__tests__/helpers/`（Vue 在对应 `__tests__/` 下的夹具文件）工厂产出；业务测试只声明差异，不在单个用例里复制替身或用类型断言绕过契约。

## 原则

- **禁止为 `ChartController` 造全量替身。** 组件 / composable 声明自己实际依赖的窄端口（`Pick<ChartController, ...>`），测试只构造这个端口的惰性输入：核心信号 + `vi.fn`，不复制领域行为。行为测试使用真实实现（如 core 的 `PriceScale` / `createObjectAxesApi`），只验证委托的接线测试直接删除。
- **项目自有类型用 `satisfies`/完整返回类型约束。** 夹具返回 `RenderContext`、`PaneInfo`、绘图 port 等完整对象；接口加成员时夹具不补就编译失败，这是替代 `@ts-nocheck` 的门禁。
- **用例只声明差异。** 工厂入参是 `Partial<...>` 或差异选项，其余走默认值；用例不再内联强转或复制夹具默认值。
- **强转集中在夹具边界。** DOM / 框架类型（`CanvasRenderingContext2D`、`HTMLElement`、`PointerEvent`、`ResizeObserver`、WebGL/WebGPU 上下文）以及无法结构化满足的类替身（如 `ChartDataManager`、`DrawingControllerInternals`）的 `as unknown as` 只允许出现在共享夹具模块内，并由夹具向消费方暴露正确类型/只读信号接口。
- **可观测性内建。** `createMockCanvasContext` 记录 `strokeLineWidths` / `strokedPaths` / `dashedPaths` 并带最小画布尺寸；渲染/交互替身的状态由内存变量承载，替换用例内手写的 store。
- **spy 签名与被测接口一致。** `vi.fn` 形参按生产签名声明，`mock.calls[i][j]` 保持类型；泛型 spy（`PluginHost.getSharedState` / `getService`、`IndicatorRenderStateReader.get`）在 vitest 类型系统下无法直接赋给泛型方法，夹具内允许集中用 `any` 返回并加说明，这是唯一允许的 `any`。
- **夹具只在测试程序编译。** `tsconfig.app.json` 排除 `**/__tests__/**`、`**/*.test.ts`、`**/*.test.tsx`；`tsconfig.vitest.json` 收集目录内与源码旁的测试。夹具仅在 vitest 类型检查下被检查，且只由 `*.test.ts` 消费，不当作测试执行。

## 当前夹具模块

| 模块 | 覆盖 |
|------|------|
| `core/.../engine/__tests__/helpers/renderTestKit.ts` | `createMockRenderContext` / `createMockBoundRenderContext` / `createMockPaneInfo` / `createMockCanvasContext` / `createMockStateReader` / `createKLineData` / `paintTestLayer` |
| `core/.../engine/__tests__/helpers/chartDomTestKit.ts` | `createChartDom` / `createCanvasGetContextMock` / `ResizeObserverMock` / `installChartDomStubs` / `stubAnimationFrame` / `installAnimationFrameQueue` |
| `core/.../engine/__tests__/helpers/chartLifecycleTestKit.ts` | `createTestChartRuntime` / `defaultOptions` / `mountChart` / `importPaneFixture` / `pointerEvent` / `installChartTestHooks` |
| `core/.../engine/__tests__/helpers/dailyBarsTestKit.ts`、`timeShareTestKit.ts`、`footprintTestKit.ts` | 对应序列数据源、品种与渲染上下文夹具 |
| `core/.../engine/__tests__/helpers/scrollContainerStub.ts` | DOM 滚动容器 stub |
| `core/.../engine/controller/__tests__/helpers/interactionTestKit.ts` | 交互控制器测试夹具 |
| `core/.../engine/data/__tests__/helpers/chartDataManagerTestKit.ts`、`symbolSpecFixture.ts` | `createMockViewport` / `createMockChartDataManager` / `createTestChartDataManager` / `createTestDocument` / `makeTestSymbolSpec` / `makeBarsPage` / `makeKLine` / `createTestProvider` 与 `makeSymbolSpec` |
| `core/.../engine/drawing/__tests__/helpers/drawingTestKit.ts`、`drawingDocumentFixture.ts` | `createDrawingObject` / 各类图元工厂 / `createDrawingFrame` / `createDrawingComputeContext` / `createDrawingAdapter` / `createFourBarTimelineAdapter` / 磁吸与角度锁定适配器 / `pointerDown`/`pointerMove` |
| `core/.../engine/indicators/__tests__/helpers/definitionsTestKit.ts`、`instanceTestKit.ts`、`metadataTestKit.ts`、`plotIndicatorTestKit.ts` | `createTestDefinitions` / `registerPlotIndicatorFixture` / `registerPlotDefinition` / `registerEmptyPlot` 与实例/元数据工厂 |
| `core/.../engine/renderers/__tests__/helpers/dailyBarsTestKit.ts` | 渲染器 K 线夹具 |
| `core/.../engine/state/__tests__/helpers/createTestChartStateKernel.ts`、`createViewportStateDeps.ts` | 按完整依赖构造测试用 `ChartStateKernel` 与视口状态依赖 |
| `core/.../controllers/__tests__/helpers/controllerTestKit.ts` | 控制器运行时、宿主与控制器夹具 |
| `core/.../data/provider/__tests__/helpers/providerTestKit.ts` | `createIsolatedProviderRegistry` / `createDataSourceFixture` / `createMockMarketDataProvider` |
| `core/.../data/stream/__tests__/helpers/eventStreamKit.ts` | `createEventStreamKit` / `unavailableEventStream` |
| `core/.../rendering/render/__tests__/helpers/rendererTestKit.ts` | `createMockRenderer`（后端只暴露 `primitives` 后端） |
| `core/.../components/anchoredVwap/__tests__/helpers/createAvwapBar.ts`、`components/mtfOverlay/__tests__/helpers/createBaseBar.ts` | 组件专用 bar 工厂 |
| `script/.../__tests__/helpers/quickJSScript.ts`、`script/.../worker/__tests__/helpers/nodeScriptWorker.ts`、`script-chart/.../__tests__/helpers/scriptTestPool.ts`、`scriptResult.ts` | QuickJS 运行、Worker 与脚本结果夹具 |
| `vue/.../composables/__tests__/testSymbols.ts`、`helpers/createTestScriptService.ts` | `makeSearchableSymbol` / `TEST_SYMBOLS` 与真实脚本服务夹具 |
| `vue/.../composables/alerts/__tests__/helpers/alertTestKit.ts` | 警报运行上下文、规则草稿与绑定夹具 |
| `vue/.../composables/chart/__tests__/rangePresetsController.ts` | 时间范围窄端口的信号 + spy |
| `vue/.../composables/commands/__tests__/chartCommandController.ts` | 命令窄端口的信号 + spy |
| `vue/.../composables/chart/scriptEditor/__tests__/helpers/editorTabState.ts` | 脚本编辑器标签状态夹具 |

## 边界

- 夹具只提供结构完整性与可观测替身，不保证默认值符合所有被测实现的业务预期；用例差异必须显式覆盖。
- 真实行为测试优先于替身行为模拟；若需要验证业务规则，使用生产实现与真实 IndexedDB / 临时文件等宿主边界，而不是复制一份领域逻辑到测试夹具。
- 新增共享夹具先判断是否已有同域工厂可复用；禁止在多个测试文件里复制同一替身或建立第二份默认值来源。
