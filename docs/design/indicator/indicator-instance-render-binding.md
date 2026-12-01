# 指标实例渲染绑定

## 背景

计算结果由 `CalculationHub` 按数据身份与计算身份保存，图表在 `onCommit` 中得到当前计划的完整结果，再按 `instanceId` 生成渲染投影。每个实例有自己的渲染投影，同一组计算输入可以跨窗格共享结果。

## 身份

| 标识                    | 作用                             | 是否进入计算请求 |
| ----------------------- | -------------------------------- | ---------------- |
| `instanceId`            | 图表上的一次启用实例             | 否               |
| `calculationKey`        | `definitionId + 计算参数 + 上下文` | 是（去重身份）   |
| `paneId`                | 实例所在绘图区                   | 否               |

渲染只认 `instanceId`。`paneId` 只决定投影落在哪个 pane，不参与状态寻址。

## 渲染读取契约

`RenderContext.indicatorStateReader` 的读取键由 `stateKey` 改为 `instanceId`：

```ts
interface IndicatorRenderStateReader {
  get<T = unknown>(instanceId: string): T | undefined
}
```

每个指标 renderer 与 scale renderer 由 `SubPaneManager` / 主图挂载时注入自己的 `instanceId`，绘制时只读取该实例的投影，不再通过 `resolveStateKey` 推导 key，也不再通过 `PluginHost.getService('indicatorScheduler')` 反查元数据。

`resolveStateKey`、`createIndicatorStateKey`、`createXxxStateKey(paneId)` 不再参与指标结果寻址。

## 实例状态

加载圈与错误条不属于渲染投影：实例状态随实例目录的 `IndicatorInstanceDescriptor.state` 发布，
由 `ChartIndicatorManager` 按「当前计算身份是否已有已提交结果」推导，与 `indicatorStateReader` 无关。
完整定义见 [指标实例状态](./indicator-instance-status.md)。

## 注入方式

- `IndicatorRendererOptions` / `IndicatorScaleRendererOptions` 增加 `instanceId`。
- 各指标自己的 renderer options（如 `RSIRendererOptions`）增加 `instanceId`。
- `createSubIndicatorRenderer` 把 `instanceId` 透传给 `definition.rendererFactory`。
- 主图实例由主图挂载路径注入 `instanceId`；主图图例需要读取多个实例，按实例列表逐个 `reader.get(instanceId)`。

## 标题信息

`GetTitleInfoFn` 增加 `instanceId` 参数，`paneTitle` 用所属 pane 的实例 ID 调用。标题读取的也是该实例的投影，不再按 `paneId` 推导 state key。

## 结果池与投影

```text
CalculationHub.onCommit（calculationKey -> CalculationResult）
  -> 按实例请求键取结果
  -> 按实例投影（instanceId -> RenderState）
  -> 帧级 reader.get(instanceId)
  -> renderer / scale renderer
```

投影中同一 pane 的多个实例各自拥有独立条目；相同参数、不同 pane 的实例共享同一份计算结果引用，但各自投影。

## 展示配置投影

`IndicatorInstance.presentation` 保存定义声明的展示配置（`presentation.defaultOptions` 的键），由 `ChartIndicatorManager` 从 Kernel 实例参数单向提取，不进入 `calculationKey`。

`composeInstanceRenderState` 把展示配置合入 renderer 读取的 `params`，Plot 投影由 `plots/impl/projectPlots.ts` 完成。价格范围与绘制读取同一份 Plot 结果。独立的展示变更更新实例快照和投影，继续使用当前计算计划。

## 边界

渲染读取只认 `instanceId`：不保留按 `stateKey` 读取的兼容分支，也不以 `instanceId -> stateKey` 反向映射作过渡。`stateComposer.ts` 提供 `composeInstanceRenderState` 投影入口。
