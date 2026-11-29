# 无图表行情与指标读取

## 背景

警报已经可以在 Node 宿主里独立运行，但行情与指标没有对应的无图表读取入口：`ChartIndicatorManager.readSeries` 绑定图表的行情身份，Agent 的 `indicator_series_query` 又依赖图表门面。Node 服务端因此只能读规则与触发记录，不能用同一份定义与运行时产出指标数据。

缺口不是计算能力：`MarketRuntime` 已经统一持有行情、定义、计算与时钟，`CalculationHub.submit` 本来就是正式的预览读取通道。缺的是三样东西：

1. 一个图表无关的读取消费者：租行情 → 等首屏历史 → 提交计算 → 投影 → 释放；
2. 请求构造与结果投影的共享位置，避免图表、Agent、服务端各写一份；
3. 把共享运行时暴露为 HTTP 读取接口。

## 决策

### 1. 请求构造只有一份

`createIndicatorCalculationRequest(definitionId, runtime, overrides)` 负责默认参数合并、JSON 值收敛与 `calculationKey` 生成。图表的实例计划与无图表读取都调用它，参数口径不再分叉。

### 2. 提交与执行失败映射只有一份

`submitIndicatorRead(hub, feed, request, displayName, signal)` 统一提交预览计算，并把 `result.error` 映射为 `INDICATOR_COMPUTE_FAILED`。图表 `readSeries` 与无图表读取共用这一份语义。

### 3. 结果投影归引擎所有

`projectIndicatorSeriesView` 从 `features/agent/impl` 移到 `engine/indicators/projection`。它只做形状投影：列声明、逐 bar 行、绘图对象、水平线与截断计数。Agent 的 `ChartAgentIndicatorSeries*` 类型改为引擎视图类型的别名；HTTP 读取直接复用同一份投影，不再定义第二套响应形状。

### 4. 无图表读取器

`createIndicatorSeriesReader({ runtime })` 每次读取：

1. 校验 `bars` / `limit` 为正整数，`resolveBarsSelection` 同时校验周期与复权并给出行情身份；
2. `definitions.load` 后解析定义，未注册直接失败，不发起取数；
3. `data.bars(spec, { aggregation: original, initialBars, deferLive: true })` 取得租约。一次性读取不建立实时连接；若图表或警报已持有同序列租约，自动复用；
4. 等 `initialHistory`：没有数据时把 `lastError` 作为取数失败（无错误则是 `NO_DATA`）；有数据则继续，实时连接的错误不属于本次历史读取。随后检查时区缺失与计算行情未注册；任何一项都抛明确错误，不提交半份结果；
5. `hub.submit` 计算，投影为表格视图；
6. `finally` 释放租约，计算行情身份随之移除。

读取器不持有 store：指标计算无状态，这是与警报唯一的合理差异。

### 5. 行情接口不新增取数入口

HTTP 的 `/bars` 调用 `MarketDataService.read`，品种解析复用 `lookupInstrumentsBySymbol` + `matchesInstrumentFilter`。没有第二套缓存、分页或来源路由；`aggregation` 固定 `original`，K 线合并属于图表展示语义，第一版不开放。

零命中返回 404；多命中返回 409 与候选描述；有源查询失败返回 502，不把“没查成”报成“不存在”。

### 6. 脚本目录是两个根，不复制

- `--script-base` 与 `--scripts` 都只读；启动时递归读取两个目录的 `.ts` 并合并。基础目录缺失是配置错误，`--scripts` 缺失按空目录处理。
- 目录脚本默认 `trusted: false`，由 QuickJS 沙箱执行；`trusted` 只影响执行后端，不改变脚本能力。
- 脚本身份由相对路径决定：`script:base/<path>`、`script:scripts/<path>`。文件重命名会改变定义身份，这是显式取舍。
- `workspace.json` 不再读取。运行期写入未开放，`save` 直接拒绝，不保留半套可写逻辑。
- `defineIndicator` / `defineAlert` 的名称与展示名在两个目录及内置脚本之间必须唯一。注册表补充了**同批次内**身份冲突检测：同一批注册中后出现的重复身份记录为 `register` 阶段失败，启动据此中止并列出冲突文件。

### 7. HTTP 错误映射

业务代码只抛 `KLineChartError` 或 `HttpError`；路由层按错误码映射状态：参数错误与无效交易日 400，品种/数据/指标不存在 404，能力不支持与计算失败 422，上游取数失败 502，取数被取消 503，其余 500。响应体统一为 `{ error, message, details? }`。

## 后果

- 指标读取与图表、Agent 使用同一份请求、同一份计算与同一种投影；没有第三条执行链。
- 历史页命中 `MarketDataCache`，不重复请求上游；但结果不跨请求缓存，重复读取会重新计算。需要缓存时应单独设计，不能塞进读取器。
- 指标目录返回定义声明原样（含 `defaultInputs`、`inputDefs`、`defaultOptions`），不在服务端再造一份 UI 投影。
- 第一版不提供分时、逐笔、实时推送与脚本写入接口；这些都需要各自的契约，不并入本次读取路径。
