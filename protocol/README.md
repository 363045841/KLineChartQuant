# KCQ Protocol v2

行情连接器、期权数据端与客户端之间的公共契约。**Schema 是唯一事实来源**，TypeScript / Go / Python 的类型都由它生成，任何语言都不再手写一份。

## 目录

```
v2/
  protocol.schema.json              # V2 核心：envelope、market model、bars、instrument
  extensions/
    options.schema.json             # V2 期权扩展：probe、resolve、chain、metrics、iv-history
  examples/
    *.json                          # 核心协议 golden 样例
    options/*.json                  # 期权扩展 golden 样例
```

## 规则

- 核心协议只描述 K 线与连接器；期权属于 V2 扩展，不修改核心 `capabilities` 的必填项。
- 扩展是加法：加字段留在 `v2`；改 envelope、改枚举语义才升 `v3`。
- 生成物禁止手改。改契约只改 schema，然后重新生成。
- `examples/` 与 schema 一起进 CI：样例必须通过校验，生成物必须无 diff。
- 字段名使用行业标准词；不造同义词、不在字段名里重复单位。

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
pnpm protocol:generate          # 生成 TS 契约并校验 examples
pnpm protocol:check             # 校验 examples + 生成物无 diff
pnpm protocol:generate --go-out ../Binance-Connector/internal/protocol
pnpm protocol:generate --py-out ../KCQ-MT5-connector/mt5connector
```

- TS 输出到 `packages/plot-contracts/src/generated/options.ts`。
- `--go-out` 调用 `omissis/go-jsonschema`，`--py-out` 调用 `datamodel-code-generator`；工具缺失时命令失败并给出安装方式。
- CI 只跑 `protocol:check`，生成物有 diff 即失败。
