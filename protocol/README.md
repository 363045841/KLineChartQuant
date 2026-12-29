# KCQ Protocol v2

行情连接器、期权数据端与客户端之间的公共契约。**Schema 是唯一事实来源**，TypeScript / Go / Python 的类型都由它生成，任何语言都不再手写一份。

## 目录

```
v2/
  protocol.schema.json              # V2 核心：envelope、probe、市场模型、品种、K 线、分时、交易日历、足迹、SSE 帧
  connector.schema.json             # V2 控制面：Connector 出站网络配置与连通性测试（不属于行情 DTO）
  extensions/
    options.schema.json             # V2 期权扩展：probe、resolve、chain、metrics、iv-history
  examples/
    *.json                          # 核心协议 golden 样例
    stream/*.json                   # SSE 帧 golden 样例
    options/*.json                  # 期权扩展 golden 样例
    connector/*.json                # 控制面网络配置与测试结果 golden 样例
```

## 规则

- 核心协议覆盖所有前端实际消费的 V2 行情 DTO 与端点；期权属于 V2 扩展，不修改核心 `capabilities` 的必填项。
- 扩展是加法：加字段留在 `v2`；改 envelope、改枚举语义才升 `v3`。
- 控制面单独成文件：`connector.schema.json` 只描述 Connector 自身出站网络配置与连通性测试，不进入 `protocol.schema.json`、`probe` 或行情能力声明。
- 生成物禁止手改。改契约只改 schema，然后重新生成。
- 每个 DTO 同时生成 TypeScript 类型与运行时守卫；HTTP / SSE / 下拉消费端边界直接调用生成守卫，不再手写第二套字段校验。
- `examples/` 与 schema 一起进 CI：样例必须通过校验，生成物必须无 diff；测试夹具必须通过生成守卫，否则在断言前显式失败。
- 字段名使用行业标准词；不造同义词、不在字段名里重复单位。
- 只有真实可缺省且缺失有独立语义的字段才写可选；缺省不表示 `false`，也不与显式 `false` 并存。
- 可缺失字段在 JSON 中应省略键；只有语义上确实允许空值的字段（如 `preClose`）才使用 `null`。
- 请求回显、可推导字段、未消费的私有字段不进入协议。

## 核心端点

| 方法 | 路径 | 请求 | 响应 `data` |
| --- | --- | --- | --- |
| GET | `/api/v2/market-data/sources/{sourceId}/probe` | — | `ProbeData` |
| POST | `/api/v2/market-data/instruments/search` | `InstrumentSearchRequest` | `InstrumentSearchData` |
| POST | `/api/v2/market-data/bars` | `BarsRequest` | `BarsData` |
| POST | `/api/v2/market-data/trading-calendar` | `TradingCalendarRequest` | `TradingCalendarData` |
| POST | `/api/v2/market-data/timeshare` | `TimeShareRequest` | `TimeShareData` |
| POST | `/api/v2/market-data/timeshare/range` | `TimeShareRangeRequest` | `TimeShareRangeData` |
| POST | `/api/v2/market-data/footprint/range` | `FootprintRequest` | `FootprintData` |
| GET | `/api/v2/market-data/sources/{sourceId}/stream` | query: `instruments`、`period`、`adjustment`、`aggregation?` | SSE `StreamFrame` |
| GET | `/api/v2/market-data/sources/{sourceId}/quotes` | query: `instruments` | SSE `StreamFrame` |

`StreamFrame` 为 `HelloFrame` / `SnapshotFrame` / `BarFrame` / `QuoteFrame` / `StatusFrame` / `PingFrame` / `ErrorFrame` 的联合。

## 期权扩展端点

| 方法 | 路径 | 响应 `data` |
| --- | --- | --- |
| GET | `/options/probe` | `OptionProbeData` |
| GET | `/options/resolve?symbol=BTCUSDT` | `OptionResolveData` |
| GET | `/options/chain?underlying=BTC&expiry=2026-12-25` | `OptionChainData` |
| GET | `/options/metrics?underlying=BTC&resolution=minute&days=30` | `OptionMetricsData` |
| GET | `/options/iv-history?underlying=BTC&days=400` | `OptionIvHistoryData` |

成功响应复用核心 `{ data, requestId }`，错误响应复用核心 `{ error, requestId }`。分页/截断一律显式：`truncated` 不静默。

## 控制面端点

| 方法 | 路径 | 请求 | 响应 |
| --- | --- | --- | --- |
| GET | `/api/v2/connector/network` | — | `SuccessEnvelope<ConnectorNetworkConfig>` |
| PUT | `/api/v2/connector/network` | `ConnectorNetworkConfig` | `204 No Content`（Connector 持久化并热应用） |
| POST | `/api/v2/connector/network/test` | `ConnectorNetworkConfig`（候选草稿，不落盘） | `SuccessEnvelope<ConnectorNetworkTestResult>` |

`ConnectorNetworkConfig` 为按 `mode` 判别的联合：`direct`、`environment`（读取标准 `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` 语义）或 `manual`（`http`/`socks5` 代理端点，无默认地址与端口）。控制面端点只允许 loopback 访问。

## 生成与消费

```bash
pnpm protocol:generate   # 生成主仓 TS 与契约包 TS/Go/Python 生成物并校验 examples
pnpm protocol:check      # 校验 examples + 所有生成物无 diff
```

主仓 `protocol/generated/` 是唯一的契约发布物：

- `protocol/generated/go`：Go module，Connector 通过 Go module 依赖引用，禁止在 Connector 仓库复制生成文件。
- `protocol/generated/python/kcq_protocol`：Python 包，Connector 通过 `kcq-market-data-protocol` 依赖引用，禁止在 Connector 仓库复制生成文件。
- 主仓前端 TS 仍生成到 `packages/core/src/data/provider/protocol/generated.ts`、`packages/plot-contracts/src/generated/options.ts`、`packages/core/src/data/connector/generated.ts`。

`--go-out` / `--py-out` 仅用于测试生成器或离线检查，不作为 Connector 的契约来源。

- 核心 TS 输出到 `packages/core/src/data/provider/protocol/generated.ts`；控制面 TS 输出到 `packages/core/src/data/connector/generated.ts`；期权扩展输出到 `packages/plot-contracts/src/generated/options.ts`。生成文件都包含类型与运行时守卫，禁止手改。
- 核心协议生成物写入所有行情 connector：Go 使用固定版本 `go-jsonschema`（`protocol.gen.go`），Python 使用固定版本 `datamodel-code-generator`（Pydantic v2，`protocol_models.py`）。
- `connector.gen.go` / `connector_models.py` 仅在显式传入 `--with-connector` 时生成，供实现网络控制面的 Connector 使用；纯本地或原始 TCP 连接器（GoTDX、MT5）不生成。`KCQ-OptionData` 由本仓 `scripts/generate-contract.mjs` 生成期权与控制面契约（`src/contracts/option.ts`、`src/contracts/connector.ts`）。
- `--check` 会同时校验 TS / Go / Python 生成物；工具缺失或版本缺失时命令显式失败。
- CI 跑 `pnpm protocol:check`，生成物有 diff 即失败。
