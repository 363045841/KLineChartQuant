# 指标实例渲染绑定

本文规定指标实例身份、结果读取与渲染层绑定的契约；不覆盖计算调度（见 [指标执行与资源生命周期](./independent-execution.md)）与实例运行时状态（见 [指标实例状态](./indicator-instance-status.md)）。

## 身份

| 标识 | 作用 | 是否进入计算请求 |
| --- | --- | --- |
| `definitionId` | 指标定义规范身份 | 是（解析元数据） |
| `instanceId` | 图表上的一次启用实例 | 否 |
| `calculationKey` | `definitionId + 计算输入`（Hub 再拼接 feed 身份/上下文） | 是（去重身份） |
| `paneId` | 实例所在绘图区身份 | 否 |

渲染只认 `instanceId`；`paneId` 只决定实例放在哪个 Pane，不参与状态寻址。相同定义、相同计算输入放在不同 Pane 共享同一计算结果键，但各自拥有独立渲染投影。

## 图层与实例身份

- 主图与副图实例共用 `ChartIndicatorManager.projectIndicators` 一条挂载路径：每次从 Kernel 实例快照生成计划（`createPlan` → `PlannedInstance`，包含 `spec`、`metadata`、`request`、`presentation`），`applyPlan` 把非渲染型实例的请求集合写入计算中枢，`releaseLayerResources` 释放运行时拥有的全部图层资源，再逐实例 `createIndicatorLayer` 挂载。
- `createIndicatorLayer`（`engine/renderers/Indicator/factory.ts`）要求显式 `instanceId`、`axisId`、`paneId`、`indicatorId` 与 `definition`；`createIndicatorLayerId(definition.getRendererName, definition.name, paneId, instanceId)` 生成 `name@instanceId` 的稳定 Layer ID，Layer `pane` 固定为目标 Pane，`role` 取定义声明或默认，`object` 描述符以 `domainId = instanceId` 进入对象树。不存在按定义 ID 拼接 `main:` 前缀、`legacy:窗格ID` 或缺失 `instanceId` 时静默跳过/补偿的逻辑。
- `layer.visible = !spec.hidden`；`layer.z += spec.ordinal`（同一 Pane 内按实例顺序叠放）。`axisId` 由 `resolveObjectAxisMap(paneAxes)` 按实例所属对象身份解析，图层绘制前由工厂 `bindRenderAxis(context, axisId)` 绑定坐标轴。
- 定义渲染能力由 `resolveIndicatorRendering(metadata)` 解析：`kind` 不是 `indicator` 时返回 `undefined`；若定义已带 `rendererFactory`（图表侧原生扩展）直接使用；否则若声明了 `plots`，附加内置 `plotRenderer` 与通用 `plotTitleInfo`；两者都没有时在挂载时抛 `[Indicator] definition ... has no renderer binding`。主图/副图、Plot 定义与自带 `rendererFactory` 的专用定义都遵循同一挂载规则，没有额外的 `mainPane` 字段或模式门槛。
- 足迹（footprint）是独立的 K 线显示模式，不经过指标实例/Layer 管线，见 [足迹显示模式](../chart/footprint-display-mode.md)。

## 渲染读取契约

`RenderContext.indicatorStateReader` 是帧级读取器：

```ts
interface IndicatorRenderStateReader {
  get<T = unknown>(instanceId: string): T | undefined
}
```

- `ChartRenderer` 每帧通过 `ChartIndicatorManager.createRenderStateReader()` 创建读取器，绑定函数 `get` 到 `getRenderStatesSnapshot()`：只返回当前活动工作区中未隐藏、周期可见（`hidden !== true` 且 `isIndicatorVisibleOnPeriod(definition.visiblePeriods, instance.timeframeVisibility)` 通过）且已提交的实例输出。
- 每个指标 renderer 在创建时通过 `IndicatorRendererOptions` 注入自己的 `instanceId`、`axisId`、`layerId`、`paneId`、`indicatorId` 与参数；绘制时只按自己的 `instanceId` 读取帧投影。不再通过 `resolveStateKey` / `stateKey` 或 `PluginHost.getService('indicatorScheduler')` 反查元数据；渲染层不写入或读取指标事实状态。
- 图例通过 `ChartIndicatorManager.createInstanceCatalog()` 的 `IndicatorInstanceCatalog` 获取实例清单（instanceId、definitionId、paneId、ordinal、hidden、state、timeframeVisibility、inputs），标题调用 `getTitleInfo(data, index, params, stateReader, instanceId, paneId, colors)`；主图图例按实例列表逐个 `reader.get(instanceId)`，不按 pane 推导 key。
- 投影是纯函数：`CalculationHub` 提交的 `results` 按 `request.key` 取结果，`composeInstanceRenderState(metadata, result, inputs, presentation, visibleRange, timestamp, colors)` 把 inputs 与展示配置合并为 renderer 参数，`projectPlots` 生成 `PlotRenderState`；每个实例按 `instanceId` 存入帧投影 Map。相同计算结果引用可被多个实例复用，但每个实例的状态投影与可见范围独立更新。
- 结果时间轴投影（原 timestamps → 当前展示时间轴）在 `ChartIndicatorManager` 的投影阶段进行，缓存按结果、时间轴、展示配置与颜色；滚动/缩放只更新可见范围（`updatePlotRange`），不触发重新计算。
- 实例状态不走渲染读取器：`IndicatorInstanceDescriptor.state` 随实例目录发布，由计划与最近提交推导（见 [指标实例状态](./indicator-instance-status.md)）。

## 展示配置投影

- 展示配置契约是 `IndicatorMetadata.presentation.defaultOptions`；`ChartIndicatorManager.resolvePresentation(metadata, params)` 按 `defaultOptions` 的键从 Kernel 实例参数中提取值（`params[key] ?? default`），结果只保存在该计划条目 `PlannedInstance.presentation`，不写入 Kernel 实例配置，也不进入计算请求键。
- `resolveDefinitionDefaultInputs(definition)` 在创建/切换定义等入口把 `runtime.defaultInputs` 与 `presentation.defaultOptions` 合并为持久化的初始实例参数；计算请求构造只读取 `runtime.defaultInputs` 的键与覆盖值。
- 展示参数变化仍更新实例快照并重新投影（`composeInstanceRenderState` 合并 inputs + presentation），计算结果复用当前计算计划；`configRevision` 不因纯展示变化递增（见 [参数分层](./indicator-parameter-layers.md)）。

## 边界

- 渲染读取只认同 `instanceId`，不保留按 `stateKey` 读取的过渡映射；不存在 `SubPaneManager` 与主图独立挂载配置。
- 图层生命周期资源表只记录运行时自己挂载的 Layer ID 用于释放，不保存实例投影镜像或业务归属决策。
