# 期权数据（`KCQ-OptionData`）

## 简介

`KCQ-OptionData` 是独立的期权数据采集与只读服务：从 Deribit 与 Binance 拉取期权链，计算聚合位（翻转位、墙位、最大痛点、净 GEX、期望波动区间、25Δ 偏斜），按天分片落盘并滚动生成小时行与日行，再通过本机只读 HTTP 服务（默认 `:8095`）提供给面板、指标脚本与 Agent。

它不是 Connector：不提供 K 线、不进入 `pnpm dev -c all` 或 `-c` 列表，由 `-o` 显式启动。数据源 id 为 `option-data`（`packages/option-data-client`）。

本地仓库与 `KCQ-OptionData` 保持同级目录（不在本 monorepo 内）。`pnpm setup:backends` 会把它与其它后端一起克隆：

```
workspace/
├── KLineChartQuant/          # 本仓库
└── KCQ-OptionData/           # 期权数据采集 + 只读服务
```

```bash
pnpm setup:backends   # 幂等：目录已存在则跳过
```

仓库地址：<https://github.com/EliteOtaku/KCQ-OptionData>；数据口径与目录说明以其 `README.md` 与 `docs/option-market-context.md` 为准。

## 数据读面

三组序列互相独立，不能拼成一条曲线：

| 读面 | 内容 | 存储（`<数据根>/options/`） | 保留期 |
| --- | --- | --- | --- |
| `chain`（原始链） | 合约、报价、IV、greeks、持仓量（OI） | `chain/<标的>`（按采样分钟写，默认 5 分钟） | 90 天 |
| `metrics`（分析快照） | 近月为主、全链（90 天内）作参考；翻转位、墙位、最大痛点、净 GEX、期望波动区间、25Δ 偏斜、P/C OI 比 | `aggregate/<标的>`（分钟行 + `hourly/` + `daily/`） | 分钟 / 小时行 365 天，日行 3650 天 |
| `ivHistory`（历史波动率） | 历史成交回填的平值 IV（30 天常数到期） | `volhistory/<标的>` | — |

清理是纯删除，不做归档。

## 使用方法

- source id：`option-data`（`packages/option-data-client/src/createOptionDataSource.ts`）
- 默认地址：`http://localhost:8095`（前端可用 `VITE_OPTION_DATA_URL` 覆盖）
- 支持标的：默认 `BTC,ETH`，可配置；默认品种映射 `BTCUSDT`/`ETHUSDT`/`SOLUSDT`/`BNBUSDT`/`XRPUSDT` → 对应标的（`resolveUnderlying` 可自定义）
- 能力声明：纯期权源，没有 K 线与品种目录；由 `MarketDataService` 的 `optionFor(symbol)` 解析读取器，图表与脚本不直连 HTTP
- 前端装配：`packages/vue/preview/main.ts` 通过 `createOptionDataSource` 注册数据源；`defineIndicator` 声明 `option: true` 的脚本通过全局 `option` 消费期权快照（`null` 表示本图没有期权能力）

## 启动方式

前置：已克隆 `KCQ-OptionData`，并在其目录内完成一次安装与构建（首次必需）：

```bash
cd ../KCQ-OptionData
pnpm install --config.minimumReleaseAge=0
pnpm build
```

之后在本仓库根目录启动：

```bash
# 前端 + 期权服务（采集循环每 60 秒一轮 + 只读 HTTP :8095）
pnpm dev -o

# 前端 + 指定 Connector + 期权服务
pnpm dev -c binance -o

# 仅期权服务（不带前端）
pnpm connector -o

# 等价简写
pnpm dev:option
```

或在 `KCQ-OptionData` 目录手动启动：

```bash
node dist/cli.js serve --port 8095
node dist/cli.js collect-options --repeat-seconds 60
```

> 期权服务**不纳入 `pnpm dev -c all`**，需显式 `-o`。

启用后前端默认连接 `http://localhost:8095`；可用环境变量覆盖：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `VITE_OPTION_DATA_URL` | `http://localhost:8095` | 前端访问的期权数据服务地址 |
| `KCQ_DATA_ROOT` | `<KCQ-OptionData>/data` | 服务读取的数据根目录 |
| `KCQ_OPTION_INTERVAL` | `60` | 采集轮次间隔（秒） |
| `KCQ_CURRENCIES` | `BTC,ETH` | 采集标的列表 |
| `KCQ_CHAIN_EVERY` | 不落链 | 原始链采样间隔（分钟），>0 才落链 |
| `KCQ_OPTION_HOST` / `KCQ_OPTION_PORT` | `localhost` / `8095` | 数据服务监听地址与端口 |

出网代理（直连 / 跟随环境变量 / 手动代理）通过本机网络配置控制接口 `GET/PUT /api/v2/connector/network` 配置，并持久化到 `<数据根>/network.json`，每轮显式读取。

## HTTP 接口

成功响应为核心 V2 信封 `{ data, requestId }`，错误响应为 `{ error, requestId }`；入参非法返回 `400`，非 GET 返回 `405`。

| 路径 | 参数 | 说明 |
| --- | --- | --- |
| `GET /health` | — | 存活检查，返回 `{"ok":true}` |
| `GET /options/probe` | — | V2 扩展 probe：扩展版本、读面与标的集合 |
| `GET /options/resolve` | `symbol` | 图表品种 → 期权标的；没有映射时为 `null` |
| `GET /options/chain` | `underlying`、`expiry`、`asOf`、`strikeMin`、`strikeMax`、`limit` | 一条原始链快照；超限显式返回 `truncated` |
| `GET /options/metrics` | `underlying`、`resolution=minute\|hour\|day`、`days`、`limit` | 分析快照序列 |
| `GET /options/iv-history` | `underlying`、`days` | 历史回填的波动率日行 |

契约位于 `protocol/v2/extensions/options.schema.json`，`KCQ-OptionData/src/contracts/option.ts` 由该 schema 生成，禁止手改。

## 已知边界

- 历史波动率 `iv-history` 需单独回填，采集循环不会生成。
- 历史聚合位与历史波动率只来自 Deribit 历史成交，目前只有 BTC / ETH；SOL / BNB / XRP 的分析快照可用，但历史相关序列为空数组。
- 原始链超过单次上限时显式 `truncated`，不静默截断；超出保留期返回 `unavailable`，不返回空数组冒充「没有数据」。
- 服务只服务本机部署，没有 CI、发布流程与许可证文件。
