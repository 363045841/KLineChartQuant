# 指标运行参数分层

本文规定指标定义的计算参数、展示配置与渲染投影的分层契约；不覆盖具体脚本语法。

## 两个互不重叠的配置入口

每个 `IndicatorMetadata` 使用：

- `runtime.defaultInputs`：只包含影响 calculator 输出的默认输入值，发送给执行层（Inline Runtime / Worker）并参与计算身份；`runtime.inputDefs` 只承载参数面板展示元信息（title/min/max/step/options/periodInput），默认值与类型仍以 `defaultInputs` 为准；`runtime.createCompute` 用于有状态计算会话，`runtime.revision` 属于计算身份。
- `presentation.defaultOptions`：只包含 renderer 展示选项（如系列显隐/样式开关），只在主线程生成渲染投影时按实例提取并合入 renderer 参数；不发送给 Runtime/Worker，不进入 `calculationKey`，不存入业务结果池。

`resolveDefinitionDefaultInputs(definition)` 把 `runtime.defaultInputs` 与 `presentation.defaultOptions` 合并成实例初始 `params`（实例配置是持久化契约，计算身份与结果模型统一叫 `inputs`）。

## 执行与投影

Chart 与 Agent 查询共同走 `createIndicatorCalculationRequest(definitionId, runtime, overrides)`：只遍历 `runtime.defaultInputs` 的键，用调用方覆盖值覆盖默认值并转为 JSON 可编码值，生成 `{ key, definitionId, inputs }`；未声明或非计算字段不会进入请求。`CalculationHub` 按 `calculationKey`（定义 + 输入 + feed 上下文）去重、排队并提交结果；Runtime/Worker 不接收调用方身份与展示配置，只返回纯 `CalculationResult`。

`ChartIndicatorManager` 对每个计划实例调用 `resolvePresentation(metadata, params)`，按 `presentation.defaultOptions` 的键取 `params[key] ?? default`；`composeInstanceRenderState` 把 `{ ...inputs, ...presentation }` 合成 renderer 读取的 `params`，再由 `projectPlots` 投影 Plot。展示配置不进入计算请求，结果池不保存展示配置。

## 版本与变更传播

- `indicatorState.configRevision` 只在计算身份变化时递增：实例集合或归属、`indicatorId`、或 `runtime.defaultInputs` 对应参数变化（无 `runtime` 时比较全部参数）。仅展示选项、hidden、timeframeVisibility、ordinal 变化不递增 `configRevision`。
- 展示配置变化仍会写入新的实例快照并触发运行时投影：`projectIndicators` 按新实例重建计划/图层与渲染投影；由于计算请求键未变，`CalculationHub` 复用已计算结果，不重新执行 calculator。展示配置变化也会使该结果对应的 Plot 投影缓存按 `presentation` 失效重建。
- 计算参数/定义/执行域变化才更换计算请求键或清空结果，使实例进入等待/重算。

## 多序列指标

多序列脚本（MA、RSI 等）在脚本内始终计算同一输入下的完整序列；显隐开关是脚本参数或输出表达（例如 `plot.*` 的 `visible`/空值），不根据宿主展示过滤改变业务计算结果。不存在单独的 `selectSeriesKeys` 展示过滤层。

## Agent 参数校验

- Agent 使用目录投影得到的定义 `inputs`（由 `defaultInputs + defaultOptions` 与 `inputDefs` 派生）声明参数；`parseIndicatorInputs` 只接受声明过的键，拒绝未知键；add 只校验显式给出的键，update 要求完整输入集（`requireComplete: true`）。
- 值校验遵循 `inputDefs`：`number` 接受有限数或数字字符串并归一为数字，检查 min/max；`boolean` 只接受布尔；`select` 必须命中声明 options；`periodInput` 必须是规范周期（或该输入允许的 `auto`），否则报错并保留原值；文本输入只接受字符串。一次返回所有问题（unknown/missing/type/range/option）并在错误中给出允许参数与当前实例输入；校验通过的值再交给指标命令/查询，不静默丢弃字段。
