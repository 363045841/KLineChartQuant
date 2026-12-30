# 期权数据是数据源能力

期权数据不是独立于数据源的第二套模型：它与 K 线、分时共用 `MarketDataSource` / `SourceCapabilities` 注册、路由与生命周期。

## 契约

- 数据源契约只有 `MarketDataSource` / `SourceCapabilities`（`packages/core/src/data/provider/types.ts`）。`bars` 可选；纯期权源可以没有品种目录与 K 线。
- 期权能力由 `SourceCapabilities.option`（`OptionCapability`: `surfaces`、可选 `underlyings` / `maxRowsPerRequest` / `retentionDays`）声明；读面实现是数据源的 `option: OptionDataSource` 附加接口（`resolveUnderlying` + `readChain` / `readMetrics` / `readIvHistory`）。
- `createRegisteredDataSource()` 校验 `option` 接口与 `capabilities.option` 同时存在或同时缺失；二者不一致时注册失败（`packages/core/src/data/provider/impl/registeredDataSource.ts`）。
- `MarketDataService.optionFor(symbol)` 是唯一读入口：按 `enabled` 与优先级查找声明了期权能力且实现了读面的源，解析标的并返回绑定 `underlying` 的 `OptionReader`；无映射或无期权源时返回 `null`，不跨源回退。
- 三个读面：
  - `chain`：原始链（合约、报价、IV、greeks、OI）
  - `metrics`：分析快照（翻转位、墙、痛点、σ 带、P/C）
  - `ivHistory`：历史回填 IV（日粒度）

## 协议

- 期权扩展契约位于 `protocol/v2/extensions/options.schema.json`，成功/错误 envelope 复用核心 `{ data, requestId }` / `{ error, requestId }`。
- TypeScript 生成物在 `packages/plot-contracts/src/generated/options.ts`，由 `pnpm protocol:generate` 生成，禁止手改；期权采集/读取服务（`KCQ-OptionData`）使用主仓同版 Schema 生成的控制面与期权契约。
- 字段使用行业标准词：`underlying`、`expiry`、`strike`、`type`、`openInterest`、`impliedVolatility`、`delta`、`gamma`、`vega`、`theta`、`maxPain`、`gammaFlip`、`riskReversal25d`。单位写进契约说明，不写进字段名。
- 响应状态由 `status`（`ok` / `stale` / `unavailable`）与 `truncated` 表达：`optionFor` 返回 `null` 表示本图没有期权能力；拿到 reader 后空数组才表示本次没有数据；超过单次上限显式 `truncated`，不静默截断。原始链保留期由 `retentionDays` 声明，超出保留期的数据由服务端返回 `unavailable` 而非空数组。
- `examples/options/` 由 CI 校验，生成物与 schema 有 diff 即失败。

## 所有权

- **采集与分析**：采集器实现派生与采集；core 不复制 GEX、翻转位、σ 带等逻辑。
- **品种映射**：归数据源 `resolveUnderlying`；core 不维护映射表或前缀猜测。
- **生命周期**：由 `MarketDataContext.registerDataSource()` 持有；注销会取消在途读取。
- **契约**：`protocol/` 是唯一事实来源；采集器从它生成类型。
- core 不 import HTTP、采集器地址或缓存实现；图表、脚本、Agent 统一经 `MarketDataService.optionFor` 取数。

## 前端消费

- `packages/option-data-client` 的 `createOptionDataSource` 实现 `OptionDataSource` 并返回纯期权 `MarketDataSource`：显式品种映射（缺省内置表，宿主可覆盖）、30 秒 TTL、同 URL 单飞、失败返回 `stale` 缓存或 `unavailable`，不放进 core。
- 浏览器组合根 `provideBrowserAppRuntime(context, scriptsEnabled, onError, { optionDataSource })` 通过 `context.registerDataSource()` 注册纯期权源；Vue 预览以 `VITE_OPTION_DATA_URL`（缺省 `http://localhost:8095`）装配适配器，销毁时注销并清理定时器。
- 调度：`useAppRuntime` 默认每 60 秒只失效 `document.definition.option === true` 的定义，让计算层重跑；页面隐藏跳过，恢复可见时补一次；适配器的短 TTL 与单飞负责实际请求合并。
- 脚本：指标在 `defineIndicator` 声明 `option: true`，宿主在计算前经同一 `OptionReader` 预取期权快照（最近 1 天分钟 + 30 天整点合并，另取 400 天回填 IV），以全局只读 `option` 注入；`option === null` 表示没有期权能力，脚本不自行取数。渲染沿用 plot API（`plot.StepLine` / `plot.Line` / 标签）。
