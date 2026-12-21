# 美股 US Stocks（`KCQ-USStocks-connector`）

## 简介

`KCQ-USStocks-connector` 是面向个人看盘的美股连接器：把 Finnhub 实时逐笔成交与 Massive 历史数据适配为 KCQ market-data V2 协议（probe / instruments/search / bars / trading-calendar / SSE stream）与 connector network 控制面。数据源 ID 为 `usstock`，默认端口 `8096`。依赖 `MASSIVE_API_KEY` 与 `FINNHUB_API_KEY`，不纳入 `pnpm dev -c all`。

- 当天实时：Finnhub WebSocket 逐笔成交，过滤美东常规盘后本地聚合成 1 分钟 K 线，以 SSE 推送 `forming` / `closed`。
- 历史回填：Massive Basic 1 分钟线与日线按需拉取、缓存到本地 SQLite；分钟线只保留 `09:30–16:00`。
- 周期：分钟 `1/2/3/5/15/30/60/120/240`（以 `09:30 ET` 为锚，不跨日）与日历周期 `D` / `W` / `M`。
- 复权：仅 `none`（`adjusted=false`，不复权）。
- 不提供：盘前 / 盘后 / 夜盘、季线 / 年线、分时、足迹、全市场搜索。

> 口径声明：日内分钟由 Finnhub 逐笔成交本地聚合，历史分钟由 Massive 1 分钟线回填；日 / 周 / 月线历史来自 Massive 日线，当天日线由实时常规盘分钟聚合，下一交易日由 Massive 日线覆盖。Massive 日线含收盘集合竞价，成交量口径与分钟聚合可能不同。仅覆盖常规交易时段、不复权，不是交易所官方 K 线，盘中可能缺分钟，成交量口径可能不完整，仅个人参考。

## 前置条件与注册

需要用户级环境变量 `MASSIVE_API_KEY`（Massive Basic，历史）与 `FINNHUB_API_KEY`（Finnhub Free，实时）。未配置时 probe 返回 `degraded`。密钥不得写入仓库、日志或聊天。

### Massive（历史分钟线 / 日线）

1. 打开 [massive.com/dashboard/signup](https://massive.com/dashboard/signup) 注册。
2. 选择免费 **Stocks Basic（$0/月）**。
3. 登录后在 [massive.com/dashboard/keys](https://massive.com/dashboard/keys) 复制 API Key，配置为 `MASSIVE_API_KEY`。

### Finnhub（实时逐笔成交）

1. 打开 [finnhub.io/register](https://finnhub.io/register) 注册。
2. 登录后在 [finnhub.io/dashboard](https://finnhub.io/dashboard) 找到 **API Key**，配置为 `FINNHUB_API_KEY`。

Windows PowerShell：

```powershell
setx MASSIVE_API_KEY "你的 Massive Key"
setx FINNHUB_API_KEY "你的 Finnhub Key"
```

macOS / Linux：

```bash
export MASSIVE_API_KEY="你的 Massive Key"
export FINNHUB_API_KEY="你的 Finnhub Key"
```

重启终端后启动：

```bash
pnpm dev -c usstock     # 前端 + 美股连接器
pnpm connector usstock  # 仅美股连接器（:8096）
```

手动注册步骤、Agent 协助清单、安全边界与代理配置见连接器仓库的 [PROVIDER_SETUP.md](https://github.com/EliteOtaku/KCQ-USStocks-connector/blob/main/docs/PROVIDER_SETUP.md)。

Massive Basic 历史约 2 年：日线最多约 500 根、周线约 105 根、月线约 25 根；更早历史返回 `exhausted`，季线 / 年线因历史不足暂不提供。

## 目录与启动

本地仓库与 `KCQ-USStocks-connector` 保持同级目录（不在本 monorepo 内）。用 `pnpm setup:backends` 一键克隆：

```text
workspace/
├── KLineChartQuant/          # 本仓库
└── KCQ-USStocks-connector/   # 美股连接器
```

```bash
pnpm setup:backends   # 幂等：目录已存在则跳过
```

前置：Python 3.12+ 与 [uv](https://docs.astral.sh/uv/)，以及上述两个 API Key。也可以直接执行 `git clone https://github.com/EliteOtaku/KCQ-USStocks-connector.git` 到同级目录：

```bash
# 仅后端（在本仓库根目录执行，等价于 cd ../KCQ-USStocks-connector && uv run python ./server.py）
pnpm connector usstock

# 或连同前端一起启动
pnpm dev -c usstock

# 或在 KCQ-USStocks-connector 目录手动启动
cd ../KCQ-USStocks-connector
uv sync
uv run python ./server.py
```

启动后服务地址为 `http://127.0.0.1:8096`。`usstock` 依赖 API Key，**不纳入 `pnpm dev -c all`**，需显式指定。

## 配置

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `MASSIVE_API_KEY` | 无 | Massive API Key；未配置时历史不可用，probe 降级 |
| `FINNHUB_API_KEY` | 无 | Finnhub API Key；未配置时实时不可用，probe 降级 |
| `USSTOCK_PORT` | `8096` | HTTP 端口 |
| `KCQ_USSTOCK_DATA_ROOT` | 连接器目录下 `data/` | SQLite 与 `network.json` 的数据目录 |
| `USSTOCK_SYMBOLS` | `SPY,QQQ,AAPL,MSFT,NVDA` | 自选清单，逗号分隔，最多 50 只；优先于 `symbols.json` |

- 自选清单也可写成 `<data_root>/symbols.json`，元素为代码字符串或 `{ "symbol": "AAPL", "name": "Apple Inc.", "type": "stock" }`；`type` 只支持 `stock` / `etf`。
- 出站代理通过 KCQ 数据源的「网络代理」或 `GET/PUT /api/v2/connector/network` 配置（`direct` / `environment` / `manual`），配置文件为 `<data_root>/network.json`。控制接口只允许本机回环访问。

## 数据口径与边界

1. 仅美东常规盘 `09:30–16:00`（半日市至 `13:00`），盘前 / 盘后 / 夜盘不进入 K 线。
2. 交易日历为 2025–2027 年 NYSE 节假日与提前收盘日表，跨年后需要更新。
3. 未封口分钟为 `forming`；分钟结束后约 2 秒封口为 `closed`；迟到成交丢弃，无成交不造分钟。
4. Massive 的 `16:00` 分钟柱混有收盘集合竞价与盘后成交，分钟聚合不纳入该柱；历史分钟取至 `15:59`，日线历史含收盘集合竞价。
5. 连接器只服务自选清单内最多 50 只美股 / ETF，不支持全市场搜索。
6. 仅用于个人看盘参考，不是交易所官方 K 线，不用于对外分发或商业服务。
