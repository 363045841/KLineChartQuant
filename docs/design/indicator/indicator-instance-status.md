# 指标实例运行时状态

本文规定指标实例唯一的运行时状态模型、推导来源与场景；不覆盖渲染结果投影（见 `indicator-instance-render-binding.md`）或资源调度（见 `independent-execution.md`）。

## 状态定义

`engine/indicators/instances/api/indicatorRenderBinding.ts` 定义：

```ts
type IndicatorInstanceState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly error: string }

resolveIndicatorState(hasResult, error): IndicatorInstanceState
```

- `loading`：当前计算身份还没有已提交结果，等待首个提交；不表达「计算任务正在执行」。
- `ready`：当前计算身份已有可展示的已提交结果。
- `error`：最近一次提交结果携带错误消息。
- 判定：`!hasResult → loading`；否则 `error === null → READY_INDICATOR_STATE`，否则 `{ status: 'error', error }`。`READY_INDICATOR_STATE` 为冻结单例。
- 状态随实例目录的 `IndicatorInstanceDescriptor.state` 一起发布（descriptor 另含 `instanceId / definitionId / paneId / ordinal / hidden / timeframeVisibility / inputs`）；图例、渲染器与其它消费者只读该状态，不自行组合计算任务、来源集合或渲染投影。

## 推导来源

`ChartIndicatorManager` 只持有两份事实：当前计划 `planned`（`instanceId → PlannedInstance`）与最近一次提交 `results`（`request.key → CalculationResult`）。`readInstanceState(instanceId)`：

1. 取 `request = planned.get(instanceId)?.request`；没有请求（渲染型无 `runtime`、未进入计划的未注册定义）直接返回 `READY_INDICATOR_STATE`。
2. 取 `result = results?.get(request.key)`；
3. `resolveIndicatorState(result !== undefined, result?.error?.message ?? null)`。

场景表：

| 场景 | 状态 | 依据 |
| --- | --- | --- |
| 首次挂载、新增实例、修改计算参数、替换定义 | `loading` | 新计算身份在最近一次提交中没有结果 |
| 行情 tick、实时帧、追加历史 | `ready` | 计算身份不变，上一份结果继续展示（新结果提交后替换） |
| 切换行情 / 执行域重置 | `loading` | `projectFeed` 换 feed / `resetResults` 清空结果 |
| 计算抛出错误 | `error` | 已提交结果携带错误消息 |
| 渲染型实例（无 `runtime`） | `ready` | 不产生计算请求，没有等待项 |
| 定义未注册、未进入计划 | `ready` | 无请求，没有等待项；目录/图例不为缺少定义的实例生成有效行 |

计算身份由 `definitionId + 计算输入` 决定，因此「是否已有结果」天然区分重算与换身份：普通重算沿用旧结果；换参数或换定义才回到首次等待。表现类/隐藏/周期可见性变化不改变计算身份与状态。

## 定义更新与结果丢弃

定义注册表 `commits` 的 `updated` / `removed` 到达时，`ChartIndicatorManager` 对 `removed` 定义调用注入的 `removeInstancesByDefinition(canonicalId)`，并丢弃这些定义的已提交结果（`dropResults`）后重新投影：被更新/移除定义的实例回到首次等待，避免同一请求键上的过期结果被当作当前结果。定义加载/替换的投影更新同时重建图层与渲染状态。

## 数据流与边界

```text
Kernel 实例 + DefinitionRegistry
  -> ChartIndicatorManager.createPlan（instanceId -> CalculationRequest）
  -> CalculationHub 提交（按 request.key）
  -> readInstanceState：planned[instanceId].request + results[request.key]
  -> resolveIndicatorState
  -> IndicatorInstanceDescriptor.state
  -> 图例加载圈 / 错误条
```

- 事实只有两份：当前计划与最近一次提交，均由 `ChartIndicatorManager` 持有；实例状态不单独落库、不逐帧缓存。
- 不存在任务级 pending 回调、异步可用性来源集合或帧级 `indicatorAvailability` 读取器；图例只读实例目录携带的状态。
