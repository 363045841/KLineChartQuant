# KCQ Protocol v2

行情连接器、期权数据端与客户端之间的公共契约。**Schema 是唯一事实来源**，TypeScript / Go / Python 的类型都由它生成，任何语言都不再手写一份。

## 目录

```
v2/
  protocol.schema.json              # V2 核心：envelope、probe、市场模型、品种、K 线、分时、交易日历、足迹、SSE 帧
  extensions/
    options.schema.json             # V2 期权扩展：probe、resolve、chain、metrics、iv-history
  examples/
    *.json                          # 核心协议 golden 样例
    stream/*.json                   # SSE 帧 golden 样例
    options/*.json                  # 期权扩展 golden 样例
```

## 规则

- 核心协议覆盖所有前端实际消费的 V2 行情 DTO 与端点；期权属于 V2 扩展，不修改核心 `capabilities` 的必填项。
- 扩展是加法：加字段留在 `v2`；改 envelope、改枚举语义才升 `v3`。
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

## 生成

```bash
pnpm protocol:generate                         # 生成主仓 TS 契约并校验 examples
pnpm protocol:check                            # 校验 examples + 生成物无 diff
pnpm protocol:generate --go-out ../GoTDX-Connector/services/tdx-api/internal/protocol --go-package protocol
pnpm protocol:generate --py-out ../KCQ-MT5-connector/mt5connector
```

- 核心 TS 输出到 `packages/core/src/data/provider/protocol/generated.ts`；期权扩展输出到 `packages/plot-contracts/src/generated/options.ts`。两个文件都包含类型与运行时守卫，禁止手改。
- 所有 5 个行情 connector 的生成物均由上述命令写入各自仓库：Go 使用固定版本 `go-jsonschema`，Python 使用固定版本 `datamodel-code-generator`（Pydantic v2）。
- `--check` 会同时校验 TS / Go / Python 生成物；工具缺失或版本缺失时命令显式失败。
- CI 跑 `pnpm protocol:check`，生成物有 diff 即失败。
