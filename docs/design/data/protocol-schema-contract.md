# 共享行情协议契约与生成物收敛

## 背景

V2 协议的 DTO 原来分散在三处手写：主仓 `packages/core/src/data/provider/protocol/types.ts`、各 Go connector 的 `internal/v1`/`internal/model`/`internal/protocol`、各 Python connector 的 Pydantic 模型。Schema 只覆盖了部分字段，且包含前端不消费的字段和与真实响应不一致的必填/可选声明，导致同一协议出现多份事实来源。

## 决策

1. **Schema 是唯一事实来源**：`protocol/v2/protocol.schema.json` 描述前端实际消费的全部核心 DTO（含流式帧），`protocol/v2/extensions/options.schema.json` 描述期权扩展；`protocol/v2/connector.schema.json` 描述连接器控制面（出站网络配置与测试），与行情数据面分离。所有语言类型由 `protocol/generate.mjs` 生成。
2. **前端自己先消费生成契约**：核心协议生成到 `packages/core/src/data/provider/protocol/generated.ts`；`protocol/types.ts`、`stream/types.ts`、`footprint/types.ts` 只保留别名/传输接口/领域模型适配，不再手写字段定义。`MarketDataProvider` 映射时移除请求回显字段，由请求参数与 `MarketModel` 推导 `timezone`、`aggregation` 等上下文。
3. **协议 DTO 与领域模型分离**：wire 类型来自生成物，内部业务类型可以保留（如 connector 的 domain 模型），但在 HTTP/SSE 边界必须经过生成类型与生成运行时守卫校验。Frontend HTTP Transport 对请求 DTO、成功/失败 envelope、响应 `data` 全部过生成守卫；SSE 帧、足迹响应、期权客户端响应也直接复用生成守卫。手写校验与 silent fallback 不再作为第二套契约。
4. **清理冗余与可选滥用**：
   - 移除：`ProbeData.latencyMs` 与扩展 `OptionProbeData.latencyMs`（前端自行计时）、`alignment`（仅 MT5 本地诊断、前端不消费）、K 线 `date`（前端忽略）、Bars/分时/交易日历/足迹响应中的请求回显字段（`instrumentId`、`period`、`adjustment`、`timezone`、`tradingDate`、`requestedDays`、`anchorTimestamp`、`rowSize`、`volumeUnit`），Binance 私有 `market`/能力扩展字段不进入核心 DTO。
   - `InstrumentReference` 收敛为 `id + providerRef`，不再同时携带 `symbol`、`exchange` 四份身份。
   - `volumeUnit` 从 Bars/TimeShare 响应上移到 `InstrumentDescriptor` 一次声明，并补齐 `tickVolume` 枚举。
   - 必填化：`protocolVersion`、`capabilities`、`marketModels`、`instrumentType`（未知用 `unknown` 表达）、`marketModelId`、`providerRef`、能力块中的布尔标志、`MarketModel.tradingDays`、Bars 的 `adjustment`/`aggregation` 等；可选字段只保留真实可缺省且缺失有独立语义的项（如 `currency`/`tickSize`/`lotSize`/`price` 等）。
   - 可缺失字段省略键，不发送 `null`；`preClose` 保留显式 `number | null`。
5. **Connector 全部使用生成类型**：
   - Go（GoTDX、Binance）：`internal/protocol/protocol.gen.go` 生成 `protocol` 包，HTTP 请求解码/响应构造与共享 SSE 帧均使用生成类型；内部业务模型仅作领域映射。
   - Python（THS、MT5、BaoStock/TradingView）：`protocol_models.py` 生成本地 Pydantic v2 模型，路由请求校验、响应 envelope、Probe/Bars/Search/Calendar 以及 MT5 SSE 帧均使用生成模型；实现网络控制面的 THS / BaoStock 同时生成 `connector_models.py` 校验控制面配置。
   - `KCQ-OptionData` 继续使用主仓期权扩展与控制面 schema 生成 `src/contracts/option.ts`、`src/contracts/connector.ts`。
   - 纯本地或原始 TCP 连接器（GoTDX、MT5）不实现控制面，不生成也不提交 connector 契约文件；`--with-connector` 仅给实现控制面的 Connector 使用。

## 生成与校验

- `pnpm protocol:generate` / `pnpm protocol:check` 同时处理 core TS、options TS、examples；`--go-out`、`--py-out` 使用固定工具版本并支持 `--check` 比对。
- TS 生成器从同一份 JSON Schema 生成类型与运行时守卫（对象必填/可选、枚举、范围、模式、数组唯一性、联合帧），消费端不再手写字段判断。
- 协议边界校验失败会直接抛出协议/传输错误，不再静默丢弃或靠宽松 mock 通过；Node 宿主测试夹具也走上同一套 HTTP Transport 校验。
- Connector 仓库提交生成物，schema 变更后由主仓命令重新生成并提交，不在 connector 手改生成文件。

## 影响

- 所有消费端只依赖 `protocol/v2`；加字段走 schema + 重新生成，改语义升 v3。
- 集成联调时如 connector 响应与 schema 不一致，由生成校验和 `protocol:check` 在提交前暴露，而不是由前端 fallback 吞掉。
