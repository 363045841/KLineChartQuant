# 对象、Pane 与独立 Y 轴

本文规定行情序列、指标与绘图如何绑定到 Pane 的独立轴，轴的 API/状态以及单帧标签与绘制顺序；Pane 容器和实例命令见 [PaneManager 领域边界](pane-manager.md)，投影协调见 [运行时投影协调者](../architecture/runtime-projection-coordinator.md)。

## 身份与归属

- Pane 只有容器身份 `id`、顺序、尺寸和 `capabilities`，不保存 price / indicator 角色；指标实例只保存 `paneId`、参数、序号与显隐，不保存 main / sub 运行时身份；移动实例的目标必须指定存在 `paneId`。定义目录的默认创建位置（`category === 'main'`）只用于初始化落点，不解释实例当前的位置或能力。
- `MAIN_PANE_ID = 'main'` 只是系统价格对象初始的容器身份，不是行情业务身份；其内容可以迁移到别的 Pane，原 `main` 在不再是唯一 Pane 且没有系统对象/绘图/指标内容时可回收；`MAIN_PANE_ID` 与渲染层表示“所有 Pane”的 `GLOBAL_PANE_ID`（Symbol）无关。
- 轴身份由 Pane 与量纲组派生：`axis:<paneId>:<groupKey>`（`parseAxisId` 校验格式，非法返回 `null`）。量纲组：
  - `AXIS_GROUP_PRICE = 'price'`：价格序列与主图（`category === 'main'`）指标共用同一价格轴；指标只有在所在 Pane 就是当前 `pricePaneId` 时才标记 `isPriceSeries`。
  - 指标定义组 `axis:<paneId>:indicator:<indicatorId>`：同一 Pane 内同一定义的多个实例共用一条轴，不同定义各占一列。
  - `AXIS_GROUP_DRAWING = 'drawing'`：只有完全没有任何对象轴声明、仅承载绘图的 Pane 才声明共享绘图轴。
- 轴配置、刻度、范围与手动区间按 `axisId` 保存在当前工作区的 `AxisState` 中；对象迁移到别的 Pane 时按目标对象的量纲组重新绑定目标轴，旧轴的配置不随对象迁移；`AxisState.synchronize` 按当前声明集合补齐创建默认配置并回收不再声明的轴，不按 Pane ID 批量清理。

## 品种行情对象与价格序列

- 一个品种行情只有一个业务对象，K 线、单日/五日分时与足迹是它的不同画法；对象身份沿用存档键 `CANDLE_RENDERER_NAME = 'candle'`，图层 ID 为 `CANDLE_LAYER_ID`（`plugin:candle`），身份名不参与画法或位置判断。`SystemObjectState.paneId['candle']` 决定当前 `pricePaneId`，缺省为 `MAIN_PANE_ID`。
- `engine/renderers/priceSeries.ts` 的 `createPriceSeriesLayer` 是主层，持有唯一对象树描述符（`RenderObjectDescriptor`），按当前 `dataView` 选择蜡烛或分时画笔并绑定所在 Pane 的 `priceAxisId(paneId)`。`createPriceSeriesLayers` 在同一 Pane 注册附属 Layer：市场轮廓覆盖层、足迹、比较线、最新价点虚线、极值标记；最新价价签与价格标签由轴标签模块统一产出，各 Layer 不自行画轴。
- `SystemObjects`（`engine/objects/impl/systemObjects.ts`）按系统对象身份管理整组 Layer 的生命周期、Pane 归属、层带 z、显隐（状态持久化到 `SystemObjectSnapshot`）；挂载时记录每个 Layer 的初始 z，主层带内附属绘制跟随对象排序（`initialZ + z - defaultZ`），不手写重复偏移。对象移动使用 `runInNewPane` 时先建新 Pane 再迁移，失败/返回 false 回收新建空 Pane，异常时回滚并抛出（回滚失败抛 `AggregateError`）。

## 绘图借轴与范围

- 绘图图元不拥有轴，也不新增右轴列。渲染、命中与拖拽都经 `resolveDrawingRenderAxis(pane, drawing)` 取轴：`ownerId === undefined` 的用户图元使用所在 Pane 的主轴（`pane.primaryAxisId`），有 `ownerId` 的脚本绘图使用 owner 对象绑定的轴（`pane.objectAxis(ownerId)`）；缺少主轴或 owner 未绑定轴时抛 `INVALID_STATE`。
- 自动价格范围由 `ChartRenderer.collectPaneDrawingRanges` 按轴分组：带 `ownerId` 的脚本绘图并入 owner 所属轴参与范围；用户手绘图元只在所在 Pane 没有对象轴（即纯绘图 Pane）时参与自动范围，在含价格序列/指标对象的 Pane 中不扩张自动范围，避免拖动图元牵动价格窗口。
- 选中图元在 `frameProjection` 中把锚点价格区间与时间区间投影为 `yAxisRanges` / `xAxisRanges`（使用描边色、透明度 0.15）；`ChartRenderer` 把当前提交层、指标层与会话拖拽层的投影合并到同一帧上下文，`paintAxisSurfaces` 用 `paintAxisRanges` 把选中区间带画在所属轴列底层，时间轴区间带与价格轴/时间轴标签读同一份本帧合并结果；拖拽预览期间区间带随会话快照实时更新，不等待提交。

## Axis API 与状态

- `ObjectAxesApi` 是公开的轴查询、配置与交互入口，挂在 `ChartController.axes`：`list()`、`bindingFor(objectId)`、`get(axisId)`、`configuration(axisId)`、`setScaleType(axisId, type, baseValue?)`、`setRangeMode`、`setSide`、`resetAxis`、`translate`、`scale`、`panPane(paneId, deltaY)`、`zoomAxis(axisId, deltaY, anchorY?)`、`hitTest(paneId, x, side)`。API 不缓存业务绑定，每次从当前对象轴声明读取。
- `AxisBinding { objectId, paneId, axisId }` 由 `resolvePaneAxes` 从对象轴声明生成：校验 Pane 列表非空且唯一、对象/Pane/轴身份非空、对象绑定不重复、轴绑定 Pane 存在且同一轴不跨 Pane；同组对象合并到同一轴，轴列顺序与格式取首个声明，可见性取组内任一对象可见。`Pane.setAxes` 只保存轴资源与对象绑定；签名或主轴变化才重建轴 map，已有 `PriceScale` 实例按 `axisId` 复用并保留范围；`Pane.setAxisColumns` 保存本帧提交的轴列几何与主轴，`Pane` 不创建默认轴。
- 轴声明按对象和量纲组收集：`collectChartAxisDeclarations` 在投影协调者同步轴配置时运行；`ObjectAxesApi` 的命令与查询复用同一份轴声明与已安装的 `Pane` 资源。格式化与小数位来自对象轴声明（指标定义 `scale.format/decimals` 或 Plot 格式），轴配置本身不区分行情或指标。
- 百分比变换必须有非零有限基准：`axisState` 校验手动基准非零有限；价格序列可选择 `auto` 基准，非价格序列没有自动基准，`setScaleType(axisId, Percent, baseValue?)` 缺基准时抛 `INVALID_PARAM`，显式基准随完整 `AxisConfig` 保存和恢复；`configuration(axisId)` 统一返回 `canSelectPercent`、`baseValue` 与当前视图可用范围模式，轴菜单消费这一份结果。
- 单轴命令一律按 `axisId` 寻址；`panPane` 对目标 Pane 的所有已初始化手动范围轴一次批量写入并投影（自动口径轴不被固化），无手动轴时返回 `false`；`zoomAxis` 对自动口径先冻结当前可见范围为手动再缩放；`hitTest` 按已提交轴列布局命中目标轴列，列外返回 `null`。

## 单帧标签与绘制

1. 每帧 `ChartRenderer` 为每个可见 Pane 构造唯一 `RenderContext`（`bindRenderAxis` 绑定所属轴身份，未指定轴时使用 Pane 主轴），各对象 Layer 使用绑定后的轴坐标提交图形与附属标签，不自行派生轴身份。
2. 帧收集阶段按 Pane 的轴生成一次 `YAxisTick`（`createYAxisTicks`），合并提交层、指标层与会话层的绘图标签（`resolveDrawingLabels`），再调用 `collectAxisLabels` 生成 `AxisLabelsFrame`：值标签按 `axisId` 分桶并在列内统一布局，时间轴标签整帧唯一、不接受 Y 轴参数；标签收集器、轴宽估算与绘制都按 `axisId` 隔离。
3. 完成本帧全部 Layer 后统一测量轴宽（`emit` `measureAxisWidths` → `commitAxisWidths` → 运行时协调者 `publishView` 提交 Pane 轴列几何），随后 `paintAxisSurfaces` 统一清理各轴列表面、用 `paintAxisRanges` 画区间带底层、用 `layoutValueAxisLabels` / `paintAxisLabels` 画标签到上层；没有任何业务 Layer 自行清轴或提前消费标签，同轴多个对象共用一列刻度且不争用其它列。
4. Layer role 只有 `content` / `drawing` / `overlay`（`scenePaintTarget` 映射到 `main` / `drawing` / `overlay` 合成目标），表达合成职责而非业务类型；内部 main 画布层名表示合成目标，不表示 Pane 身份。

## 异常与验证边界

- 不存在的对象轴、未注册 Pane/轴、非法绑定、重复轴/对象绑定、非法刻度/范围/平移参数在 API 与 `resolvePaneAxes` 入口抛 `KLineChartError`（`NOT_REGISTERED` / `INVALID_STATE` / `INVALID_PARAM`）；读取方不静默回退到其它对象的轴或默认基准。
- Scene 不捕获业务 Layer 的绘制异常，异常向帧事务调用方传播；`Scene.dispose()` 逐 Layer 隔离释放错误并继续释放其余资源，最后抛 `AggregateError`。新建 Pane 的迁移失败由 `runInNewPane` 回收容器并重新抛出原错误。
- `engine/__tests__/chart.indicators.test.ts`、`chart.panes.test.ts`、`chart.objects.test.ts`、`pane/__tests__/objectAxes.test.ts` 与 `axisLabels/__tests__` 覆盖量纲组合并、同定义共轴、绘图绑定主轴且不新增列、迁移后重绑目标轴、删除回收、非法绑定拒绝、百分比基准缺失拒绝、最新价签与选中区间带同帧跟随以及 Scene 资源释放隔离。
