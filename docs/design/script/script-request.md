# Script Request 与共享行情

## 调用与编译

- `request.security(symbol, timeframe, expression, options?)` 在 `onBar` 顶层声明。`expression` 是无参数同步函数，在独立目标行情运行态逐根执行，返回标量、`Series` 或元组；`Series` 在目标上下文物化为数值，元组只读。回调可以使用 `input`，但不能捕获 `onBar` 的其他局部变量。
- `request.securityLowerTf(symbol, timeframe, expression, options?)` 在同主图槽位内返回全部可用明细（时间升序），元组转为列数组；`timeframe` 允许规范周期或虚拟值 `auto`。`auto` 由宿主按主图周期、能力声明的可用周期与 `calcLookbackMinutes` / `maxBars`（默认 20000、受 `DEFAULT_INTRABAR_LIMIT` 限制）解析；显式 `calcBarsCount` 与 `calcLookbackMinutes` 互斥，且 `auto` 不接受 `calcBarsCount`。
- `request.security` 只接受同周期或更高周期；低于主图的周期必须使用 `request.securityLowerTf`（其周期高于主图时默认报错，`ignoreInvalidTimeframe: true` 返回空数组）。
- 编译期拒绝嵌套 Request、分支/循环中的 Request 与对 `onBar` 局部计算值的捕获；捕获 `input` 的值会被重写为独立表达式。局部捕获检查复用语义会话的 TypeScript 类型程序，不依赖浏览器缺失的 `ts.sys`。
- 请求的 `symbol`、`timeframe`、`expression` 与 `options` 由编译改写为 `SecurityRequest` 计划；Worker 的 `requests(id, { params, symbol })` 只求值计划，宿主读取目标行情后通过既有 `run` 消息执行。原生与 QuickJS 共用计划、执行与对齐函数；每个目标表达式拥有独立运行态与 `ta` 缓存。
- 请求上下文经 `requestExecutionSource` 等序列化时保留 `NaN` / `Infinity`，不用 JSON 的 `null` 替换缺值。
- 缺少目标行情快照直接报错，不借用主图数据。`options.source` 省略时沿用图表品种来源；请求其他来源时由脚本显式提供 `DataSource` 枚举，不会跨来源自动搜索或回退。请求品种与图表品种相同时继承已解析品种描述。
- `calcBarsCount` 是主图历史起点之前额外加载的目标周期预热根数，缺省 300；实际读取受 `DEFAULT_INTRABAR_LIMIT` 约束。

## 周期与输入声明

- 目标周期使用共享 `KLinePeriod` 规范字符串（裸数字为分钟，`S/D/W/M` 为单位后缀）；标准常量只是可读别名，合法性统一由 `parseKLinePeriod` 校验，非规范写法直接拒绝。
- `input.timeframe` / `input.detailTimeframe` 的 `periodInput` 显式声明取值来源：省略 `options` 时为 `capability`（宿主按当前品种能力解析），显式 `options` 时为 `explicit`（脚本限定子集）；`detailTimeframe` 额外允许虚拟值 `auto`。
- `SecurityRequest.timeframe` 在计划中保留字符串，由 core 请求路径解析校验，编辑器不维护第二份校验表。

## 行情与所有权

- 事实由 `MarketDataService` 及其查询缓存保存；脚本读取历史通过 core 的 `readIndicatorBars`：从当前目标范围向前按游标分页，直到覆盖主图历史起点之前 `calcBarsCount` 根预热或数据源耗尽，不估算交易日历、不另建网络查询实现。
- 主图、比较与 Request 的实时序列统一由 `MarketDataService` 按完整序列身份复用；比较与 Request 共用缓存与连接，按完整身份区分。
- 比较保留展示与加载状态；Request 保留目标周期计算与对齐。移除比较时保留脚本仍使用的 Buffer；脚本释放时保留比较或主图仍使用的 Buffer。
- 目标序列以 `diffBars` 计算增量变更（仅追加或等长尾部更新；其它为 `reset`）；更新写入共享缓存与 Buffer，过期异步结果由请求版本屏障丢弃。历史合并没有新增时间戳时不发布存储变更，避免 Request 读取共享主图序列反复触发自身重算。
- Request 对齐使用主图右边界（主图相邻 bar 的收盘时间或下一主图 bar 时间）与相邻目标实际时间戳判断结果是否可用，不把高周期最终值铺满整个桶；`gaps: 'off'` 延续最近结果，`gaps: 'on'` 只在新目标结果出现时输出，其余点保持形状并填 `NaN`。末根读取当前目标桶最新快照，目标数据变化后重算；当前不提供防重绘信号保证。

## 验证

测试覆盖双后端目标周期均线、元组蜡烛、来源枚举、局部捕获拒绝、`securityLowerTf` 上下周期校验与 `auto` 对齐、缺少 `ts.sys` 的浏览器式编译，以及 compare/Request 共享 Buffer 的释放顺序。位置：`packages/script/src/request/__tests__/`、`packages/core/src/engine/calculation/market/__tests__/readIndicatorBars.test.ts`。
