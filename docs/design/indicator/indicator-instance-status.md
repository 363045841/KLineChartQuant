# 指标实例运行时状态

## 问题

图例加载圈曾直接消费计算中枢的 `onPending`。它表达的是「计算任务正在执行」，而行情每个 tick 都会让结果过期并重新排队，于是已有结果的实例在每次重算时都亮起加载圈；解耦前，状态不存在定义，只是 `pending + result + error` 在消费方临时拼出来的布尔组合，`INDICATOR_AVAILABILITY_SERVICE` 还额外维护了一份来源集合缓存。

## 决策

指标实例只有一个运行时状态，由 `ChartIndicatorManager` 从「当前计算身份是否已有已提交结果」推导：

| 状态      | 含义                                       |
| --------- | ------------------------------------------ |
| `loading` | 当前计算身份还没有已提交结果，等待首个提交 |
| `ready`   | 当前计算身份已有可展示的已提交结果         |
| `error`   | 最近一次提交的结果携带错误                 |

`resolveIndicatorState(hasResult, error)` 是唯一推导入口；状态随实例目录的 `IndicatorInstanceDescriptor.state` 一起发布，图例、渲染器与其它消费者只读该状态，不再自行组合计算任务、来源集合或渲染投影。

## 状态与场景

| 场景                                       | 状态      | 依据                                     |
| ------------------------------------------ | --------- | ---------------------------------------- |
| 首次挂载、新增实例、修改参数、替换定义     | `loading` | 当前计算身份在最近一次提交里没有结果     |
| 行情 tick、实时帧、追加历史                | `ready`   | 计算身份不变，上一份结果继续展示         |
| 切换行情 / 执行域重置                      | `loading` | 结果仓库随执行域清空                     |
| 计算抛出错误                               | `error`   | 已提交结果携带错误消息                   |
| 渲染型实例（无 `runtime`）                 | `ready`   | 不产生计算请求，没有等待项               |
| 定义尚未注册、未进入计划                   | `ready`   | 没有等待项；图例也不会为它生成展示行     |

计算身份由 `definitionId + inputs` 决定，因此「是否已有结果」天然区分了重算与换身份：普通重算沿用旧结果，换参数或换定义才回到首次等待，不需要任何「是不是首次」「是不是 tick」的标记。

定义注册表提交 `updated` / `removed` 时，适配器同步丢弃这些定义的已提交结果，让状态回到 `loading`；否则同一请求键上的旧快照会被误认为当前实现的结果。

## 数据流

```text
Kernel 实例 + 定义
  -> ChartIndicatorManager.createPlan（instanceId -> CalculationRequest）
  -> CalculationHub 提交（按 request.key）
  -> readInstanceState：planned[instanceId].request + results[request.key]
  -> resolveIndicatorState
  -> IndicatorInstanceDescriptor.state
  -> 图例加载圈 / 错误条
```

事实只有两份：当前计划与最近一次提交，二者都由 `ChartIndicatorManager` 持有。实例状态不单独落库、不逐帧缓存，也没有第三份「来源集合」。

## 删除的通道

- `INDICATOR_AVAILABILITY_SERVICE`、`IndicatorAvailabilityReporter`、`IndicatorAvailabilityRegistry` 与 `INDICATOR_AVAILABILITY_SOURCE`：状态不再来自多来源上报，零消费方的扩展点一并移除。
- `CalculationRequest.owners` 与 `CalculationClientHandlers.onPending`：只服务于状态上报，随状态定义一起删除。
- `RenderContext.indicatorAvailability`：图例不再需要帧级可用性读取器，状态随实例目录下发。

## 验收

- `resolveIndicatorState` 真值表覆盖三态，并对「没有结果时忽略陈旧错误」给出约束。
- 图例行投影按状态映射加载圈与错误条，不读取其它信号。
- 计算中枢用例不再出现 `onPending`；实时脚本用例以 `peek` 观察结果产出顺序验证快慢身份互不阻塞。
