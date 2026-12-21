## 📡 数据源

KLineChart 需要行情数据后端支持。支持的数据源如下：

| 数据源 | 说明 | 文档 |
|---|---|---|
| `gotdx` | 通达信（GOTDX）行情：A 股 / 期货 / MAC，由 `GoTDX-Connector` 提供 | [GoTDX-Connector]({{root}}docs/data-sources/klinechartquantgo.zh-CN.md) |
| `binance` | Binance 现货 K 线与真实逐笔成交（足迹图 / 订单流），由 `Binance-Connector` 提供 | [Binance-Connector](https://github.com/363045841/Binance-Connector) |
| `baostock` | BaoStock A 股日 / 周 / 月及分钟 K 线，由 `Baostock-Tradingview-Connector` 提供 | [BaoStock]({{root}}docs/data-sources/baostock.zh-CN.md) |
| `tradingview` | TradingView 全球品种，由 `Baostock-Tradingview-Connector` 提供 | [BaoStock]({{root}}docs/data-sources/baostock.zh-CN.md) |
| `mt5` | MT5（Exness）本地终端：外汇 / 金属 / 加密 CFD，由 `KCQ-MT5-connector` 提供 | [MT5]({{root}}docs/data-sources/mt5.zh-CN.md) |
| `ths` | 同花顺（THS）日线：A 股 / 指数 / ETF / 期货 / 期权，需 API Key，由 `KCQ-THS-connector` 提供 | [THS]({{root}}docs/data-sources/ths.zh-CN.md) |
| `usstock` | 美股：Finnhub 逐笔聚合实时分钟 + Massive 历史分钟与日线，覆盖分钟与日 / 周 / 月线，需 Massive 与 Finnhub API Key，仅常规盘、不复权，由 `KCQ-USStocks-connector` 提供 | [美股]({{root}}docs/data-sources/usstock.zh-CN.md) |
| `option-data` | Deribit / Binance 期权：原始链、聚合位（翻转位 / 墙位 / 最大痛点 / 净 GEX / 期望波动区间 / 25Δ 偏斜）与历史波动率，由 `KCQ-OptionData` 提供只读 HTTP（`:8095`），用 `-o` 启动，不属于 Connector，不提供 K 线 | [期权数据]({{root}}docs/data-sources/option-data.zh-CN.md) |
| `mock` | 调试用：本地按需生成无限 MOCK 日线，无需后端，探测恒为在线 | — |

后端仓库与本仓库同级（不在 monorepo 内）。

### 美股 API Key 注册（Massive + Finnhub）

`usstock` 连接器使用两个免费档 API。首次启动前先注册并配置用户级环境变量：

1. **Massive**（历史分钟线、日线）：打开 [massive.com/dashboard/signup](https://massive.com/dashboard/signup) 注册，选择 **Stocks Basic（$0/月）**，登录后在 [massive.com/dashboard/keys](https://massive.com/dashboard/keys) 复制 API Key，配置为 `MASSIVE_API_KEY`。
2. **Finnhub**（实时逐笔成交聚合）：打开 [finnhub.io/register](https://finnhub.io/register) 注册，登录后在 [finnhub.io/dashboard](https://finnhub.io/dashboard) 找到 **API Key**，配置为 `FINNHUB_API_KEY`。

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

重启终端后启动连接器和前端：

```bash
pnpm dev -c usstock     # 前端 + 美股连接器
pnpm connector usstock  # 仅启动美股连接器（:8096）
```

`usstock` 依赖 API Key，因此不纳入 `pnpm dev -c all`，需要显式指定。两个 Key 都有免费额度限制，当前额度和付费升级以各自官网套餐为准。不要把密钥写入仓库、日志、Issue 或聊天。

### 一条命令启动开发环境

先安装数据源后端：

```bash
pnpm setup:backends
```

再 `pnpm dev` 带 `-c` 参数即可同时启动前端与选定的数据源后端：

```bash
pnpm dev                      # 仅前端（Vite 开发服务器）
pnpm dev -c all               # 前端 + 全部后端（gotdx + binance + baostock，不含 mt5 / ths / usstock）
pnpm dev -c gotdx baostock    # 前端 + 指定的后端
pnpm dev -c mt5               # 前端 + MT5 本地终端（Windows + 已登录 MT5 (Exness) 终端）
pnpm dev -c usstock           # 前端 + 美股逐笔聚合（需 Massive 与 Finnhub API Key）
pnpm dev -c tdx               # 支持别名（tdx / g / b / bnb / m / all）
pnpm dev -o                   # 前端 + 期权服务（采集循环 + 只读 :8095，不属于 connector）
pnpm dev -c binance -o        # 前端 + 指定 connector + 期权服务
pnpm dev -c all --lan         # 同上，前端绑定 0.0.0.0（局域网可访问）
```

`-o` 启动独立的期权数据服务 `KCQ-OptionData`：采集循环（每 60 秒）与数据 HTTP 服务（`:8095`，行情只读 + 本机网络配置控制接口），不进入 `-c` 或 `all`；首次克隆后需在该目录执行 `pnpm install --config.minimumReleaseAge=0 && pnpm build`。出网代理（直连、环境变量或手动代理）通过 Connector 网络配置接口（`GET/PUT /api/v2/connector/network`）配置并按服务持久化。数据根默认 `<KCQ-OptionData>/data`（可用 `KCQ_DATA_ROOT` 覆盖），前端默认连接 `http://localhost:8095`（可用 `VITE_OPTION_DATA_URL` 覆盖）。历史波动率 `iv-history` 需单独回填，采集循环不会生成。

常用简写命令：

```bash
pnpm dev:all                  # 前端 + 全部后端
pnpm dev:g                    # 前端 + gotdx 通达信
pnpm dev:b                    # 前端 + BaoStock / TradingView
pnpm dev:bnb                  # 前端 + Binance 现货行情
pnpm dev:mt5                  # 前端 + MT5 本地终端
pnpm dev:option               # 前端 + 期权服务
pnpm dev:lan:all              # 前端（0.0.0.0）+ 全部后端
```

并行进程的日志集中在同一终端，并用彩色来源前缀区分：`[vite]`、`[gotdx]`、`[binance]`、`[baostock]`、`[mt5]`、`[usstock]`、`[option]`。

Windows PowerShell 下如果要求 Ctrl+C 后先输出完关闭日志、最后才显示新提示符，请直接运行 `node scripts/dev.mjs -c gotdx`（其他 `-c` 参数同上）。`pnpm dev` 会额外启动一个 pnpm 进程，它自己也会收到 Ctrl+C，无法由子脚本控制它何时输出 `[ELIFECYCLE]`。

仅启动后端（不带前端）：

```bash
pnpm connector                # 全部后端（不含 mt5 / ths / usstock）
pnpm connector gotdx          # gotdx 通达信（:8080）
pnpm connector binance        # Binance 现货 K 线 / 逐笔成交（:8091）
pnpm connector baostock       # BaoStock / TradingView（:8000）
pnpm connector mt5            # MT5 本地终端（:8090，Windows + 已登录 MT5 (Exness) 终端）
pnpm connector usstock        # 美股逐笔聚合（:8096，需 MASSIVE_API_KEY 与 FINNHUB_API_KEY）
pnpm connector -o             # 期权服务（采集 + 只读 :8095，不属于 connector）
```

仅启动后端且需要相同的退出顺序时，运行 `node scripts/start-connector.mjs gotdx`。

执行 `pnpm setup:backends` 后无需任何额外配置。开发服务器代理 `/api/stock` → `:8000`（Baostock-Tradingview-Connector）、`/api/public` → `:8080`（GoTDX-Connector）。
