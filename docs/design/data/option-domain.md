# 期权数据是数据源能力

## 背景

期权数据不来自 K 线源，而是来自独立的采集器与只读服务。它有两种形态：

- **原始链**：到期 × 行权价 × 方向的合约集合，每条合约带报价、IV、greeks 与 OI；
- **分析结果**：跨合约聚合后的翻转位、墙、痛点、σ 带和历史 IV。

此前把取数做成一个独立的 `OptionFeed`，从 runtime 直接注入脚本上下文：它没有注册、路由、缓存、生命周期和健康检查，品种映射被写回 core，契约在采集器里另有一份手抄副本。问题不在“端口”，而在这条链路没有层。

## 结论

**期权是数据源的一种能力，不是第二套数据源模型。**

- 数据源契约继续只有一个：`MarketDataSource` + `SourceCapabilities`。
- `bars` 从必填变为可选；纯期权源可以没有品种目录、没有 K 线。
- 期权能力由 `SourceCapabilities.option` 声明，读面实现是 source 的 `option` 附加接口。
- `MarketDataService` 是唯一读入口；`optionFor(symbol)` 按能力与优先序解析 reader。
- 脚本上下文只拿绑定标的的 `OptionReader`；没有映射时为 `null`。

一个能力，三个读面：

| 读面 | 内容 |
| --- | --- |
| `chain` | 原始链：合约、报价、IV、greeks、OI |
| `metrics` | 分析快照：翻转位、墙、痛点、σ 带、P/C |
| `ivHistory` | 历史回填 IV：日粒度、30 天常数到期 |

## 契约

契约位于 `protocol/v2/extensions/options.schema.json`，属于 V2 扩展协议：

- 核心 v2 协议继续描述 K 线与连接器，不修改核心 `capabilities` 的必填项；
- 期权扩展有自己的 probe、信封复用核心 `{ data, requestId }` / `{ error, requestId }`；
- TS/Go/Python 类型由 schema 生成，禁止手写第二份；
- `examples/options/` 在 CI 中校验，生成物有 diff 即失败。

字段名使用行业标准词：`underlying`、`expiry`、`strike`、`type`、`openInterest`、`impliedVolatility`、`delta`、`gamma`、`vega`、`theta`、`maxPain`、`gammaFlip`、`riskReversal25d`。单位写进契约说明，不写进字段名。

## 语义

- `optionFor(symbol) === null`：本图没有期权能力（没有映射，或没有期权源）。
- 拿到 reader 后，空数组表示“本次没有数据”；失败、过期、不可用由响应的 `status` 表达。
- 链超过单次上限时显式 `truncated`，不静默截断。
- 原始链保留期由 `retentionDays` 声明（当前 90 天）；超出保留期返回 `unavailable`，不返回空数组冒充“没有数据”。

## 所有权

- **采集与分析**：采集器一处实现，core 不复制 GEX、翻转位、σ 带等派生逻辑。
- **品种映射**：归数据源（`resolveUnderlying`），core 不再维护映射表。
- **生命周期**：由数据源注册表持有，`dispose` 取消在途读取；不再有 runtime 注入的游离端口。
- **契约**：`protocol/` 是唯一事实来源；采集器从它生成，不再手抄。

## 不变量

- core 不 import HTTP、采集器地址或缓存实现。
- 图表、脚本、Agent 都通过 `MarketDataService` 的 reader 取数，不直接拿 source 实例。
- 两处计算上下文（共享运行时与图表临时计算）使用同一份 `optionFor` 结果，不各自拼装。
- 不保留兼容层、旧字段别名或第二套期权端口。

## 前端消费

- **适配器**：`packages/option-data-client` 实现 `OptionDataSource`，把采集器 V2 端点映射成 core 类型；显式品种映射、30 秒 TTL、同 URL 单飞、失败返回 `stale` 缓存或 `unavailable`。不放进 core，不绕过 `MarketDataService`。
- **注册**：`provideBrowserAppRuntime(context, scriptsEnabled, onError, { optionDataSource })` 把纯期权源注册进 `MarketDataContext`；工作台预览通过 `VITE_OPTION_DATA_URL`（缺省 `http://localhost:8095`）装配适配器。
- **调度**：运行时每 60 秒只失效 `document.definition.option === true` 的定义，让计算层重跑脚本；页面隐藏跳过，恢复可见补一次；销毁时清理计时器并取消注册。
- **脚本**：脚本在 `defineIndicator` 声明 `option: true`，宿主在计算前通过同一 `OptionReader` 预取期权快照（最近 1 天分钟 + 30 天整点合并，另取 400 天回填 IV），以全局 `option` 注入；`option === null` 表示没有期权能力，脚本不自行取数。
- **渲染**：沿用现有 plot API（`plot.StepLine` / `plot.Line` / `label`），不新增渲染路径。
