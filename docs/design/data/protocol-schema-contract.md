# 共享行情协议契约与生成物

## 事实来源

`protocol/` 是行情协议的唯一事实来源，所有 DTO 与运行时守卫由 `protocol/generate.mjs` 从 JSON Schema 生成，禁止在消费端手写第二份：

- `protocol/v2/protocol.schema.json`：核心数据面 DTO（probe、catalog、K 线、分时、交易日历、足迹、流式帧）。
- `protocol/v2/extensions/options.schema.json`：期权扩展 DTO。
- `protocol/v2/connector.schema.json`：连接器控制面（出站网络配置与测试），与数据面分离。
- 主仓生成物：核心 `packages/core/src/data/provider/protocol/generated.ts`、期权 `packages/plot-contracts/src/generated/options.ts`、连接器控制面 `packages/core/src/data/connector/generated.ts`，每份同时包含 TypeScript 类型与运行时守卫。
- `protocol/v2/examples/` 覆盖核心、流式帧、期权与连接器控制面示例，由生成器按 Schema 校验。

## 生成与校验

- `pnpm protocol:generate` 同时处理主仓 TypeScript 类型/守卫、期权生成物与 examples；`pnpm protocol:check` 为只读校验，有 diff 或示例不合法即失败。
- 默认同时生成主仓 `protocol/generated/go` 独立 Go module 与 `protocol/generated/python/kcq_protocol` Python 包，包含核心协议与控制面模型；它们是 Connector 消费的唯一发布物。
- `--go-out <dir>` / `--py-out <dir>` 只用于测试生成器或特殊离线构建覆盖输出目录；`--check` 可组合用于只读比对；生成器使用固定版本的外部工具（`GO_JSONSCHEMA_VERSION`、`DATAMODEL_CODE_GENERATOR_VERSION`）。
- Connector 仓库不保存生成物副本：Go Connector 通过 Go module 依赖 `github.com/363045841/KLineChartQuant/protocol/generated/go`，Python Connector 通过 `kcq-market-data-protocol` 依赖消费；Schema 变更后只在主仓重新生成并发布契约包。
- 生成守卫校验对象必填/可选字段、枚举、数值范围与模式、数组唯一性、联合帧；任何不符合契约的 HTTP/SSE/期权/控制面数据在边界直接抛协议或传输错误，不静默丢弃、不用宽松 fallback 吞错。

## DTO 契约

- `packages/core/src/data/provider/protocol/types.ts`、`stream/types.ts`、`footprint/types.ts` 只保留别名、传输接口与领域模型适配，wire 字段来自生成物。
- HTTP Transport 对请求 DTO、成功/失败 envelope 与响应 `data` 全部经过生成守卫；SSE 帧、足迹响应、期权客户端响应、连接器控制面响应同样复用生成守卫。
- `MarketDataProvider` 映射时移除请求回显字段，由请求参数与领域模型推导 `timezone`、`aggregation` 等领域上下文；`observedCapabilities` 等观测字段不回写声明。
- DTO 形状规则：
  - 读请求以稳定 `instrumentId` 寻址品种，`providerRef` 作为 Connector 颁发的可选路由句柄随 Catalog 原样回传，不再嵌套成引用对象；`symbol` / `exchange` 不进入请求。
  - 能力由共享 `Capabilities` 块表达：`capabilities.bars`、`capabilities.tradingCalendar`、`capabilities.timeShare`（对象存在即支持，`maxTradingDays` 声明多日上限）、`capabilities.footprint`。`SourceCapabilities` 只保留源级 `instrumentTypes` / `aggregations` 与共享能力块，不再发送 `liveBars` 或冗余 false 标志。
  - `volumeUnit` 由 `InstrumentDescriptor` 一次声明；Bars/分时响应不重复；分时单日与范围统一为 `TimeShareSeries`（含 `tradingDate`、`preClose`、`items`）；流式帧复用同一 `Bar` 定义。
  - 必填字段包括 `protocolVersion`、`status`、`checkedAt`、`capabilities`、`marketModels`、`instrumentType`（未知为 `unknown`）、`marketModelId`、`MarketModel` 的交易日/边界/时段字段、Bars 的 `adjustment` / `aggregation`。
  - 只有真实可缺省且缺失有独立语义的字段才可选（如 `providerRef`、`currency`、`tickSize`、`lotSize`）；可缺省字段缺失时省略键，不发 `null`；`preClose` 例外地使用显式 `number | null`。
  - probe 不携带 `latencyMs`（由前端计时）和 `alignment`；K 线不携带 `date`；Bars/分时/交易日历/足迹响应不携带请求回显字段；Binance 私有扩展字段不进入核心 DTO。
- 连接器用生成类型做路由校验与响应构造；Go 使用 `internal/protocol` 生成包，Python 使用生成 Pydantic v2 模型；OptionData 使用主仓生成的期权与控制面模型。
- 改字段先改 Schema 并重新生成；改语义升协议版本。

## 影响

所有消费端只依赖 `protocol/v2`。若 Connector 响应与 Schema 不一致，由生成守卫和 `pnpm protocol:check` 在集成前暴露，不依赖前端宽松校验或 fallback 兜底。
