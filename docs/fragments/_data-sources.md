## 📡 Data Sources

KLineChart requires a market data backend. Supported data sources:

| Data Source | Description | Docs |
|---|---|---|
| `gotdx` | Tongdaxin (GOTDX) quotes: A-share / futures / MAC, served by `GoTDX-Connector` | [GoTDX-Connector]({{root}}docs/data-sources/klinechartquantgo.zh-CN.md) |
| `binance` | Binance Spot K-lines and real tick-by-tick trades (footprint / order-flow), served by `Binance-Connector` | [Binance-Connector](https://github.com/363045841/Binance-Connector) |
| `baostock` | BaoStock A-share daily / weekly / monthly & minute K-lines, served by `Baostock-Tradingview-Connector` | [BaoStock]({{root}}docs/data-sources/baostock.zh-CN.md) |
| `tradingview` | TradingView global instruments, served by `Baostock-Tradingview-Connector` | [BaoStock]({{root}}docs/data-sources/baostock.zh-CN.md) |
| `mt5` | MT5 (Exness) local terminal: forex / metals / crypto CFDs, served by `KCQ-MT5-connector` | [MT5]({{root}}docs/data-sources/mt5.zh-CN.md) |
| `ths` | Tonghuashun (THS) daily K-lines: A-share / index / ETF / futures / options, requires API Key, served by `KCQ-THS-connector` | [THS]({{root}}docs/data-sources/ths.zh-CN.md) |
| `usstock` | US stocks: Finnhub trade-aggregated realtime minutes + Massive historical minutes & daily bars, covering minute and D/W/M K-lines, requires Massive and Finnhub API keys, regular session only, unadjusted, served by `KCQ-USStocks-connector` | [US Stocks]({{root}}docs/data-sources/usstock.zh-CN.md) |
| `option-data` | Deribit / Binance options: raw chain, aggregate levels (flip / walls / max pain / net GEX / expected-move bands / 25Δ skew) and historical IV, served by `KCQ-OptionData` on `:8095` (`-o`, not a connector, no K-lines) | [Option Data]({{root}}docs/data-sources/option-data.zh-CN.md) |
| `mock` | Debug only: local on-demand infinite MOCK daily bars, no backend needed, always online | — |

Backend repos live alongside this one (outside the monorepo).

### US Stocks API Keys (Massive + Finnhub)

The `usstock` connector uses two free-tier APIs. Register both and set user-level environment variables before first startup:

1. **Massive** (historical minutes and daily bars): sign up at [massive.com/dashboard/signup](https://massive.com/dashboard/signup), choose **Stocks Basic ($0/month)**, copy the key from [massive.com/dashboard/keys](https://massive.com/dashboard/keys), and set `MASSIVE_API_KEY`.
2. **Finnhub** (realtime trade aggregation): register at [finnhub.io/register](https://finnhub.io/register), copy the **API Key** from [finnhub.io/dashboard](https://finnhub.io/dashboard), and set `FINNHUB_API_KEY`.

Windows PowerShell:

```powershell
setx MASSIVE_API_KEY "your-massive-key"
setx FINNHUB_API_KEY "your-finnhub-key"
```

macOS / Linux:

```bash
export MASSIVE_API_KEY="your-massive-key"
export FINNHUB_API_KEY="your-finnhub-key"
```

Restart the terminal, then start the connector and frontend:

```bash
pnpm dev -c usstock     # frontend + US stock connector
pnpm connector usstock  # US stock connector only (:8096)
```

`usstock` is intentionally excluded from `-c all` because it requires API keys. Both keys are free-tier plans with usage limits; current quotas and paid upgrades are subject to each provider's pricing. Never commit keys or paste them into issues/logs.

### One-Command Dev Startup

Clone the data-source backends first (idempotent: skips directories that already exist):

```bash
pnpm setup:backends
```

Then run `pnpm dev` with a `-c` argument to start the frontend and the selected connectors together:

```bash
pnpm dev                      # frontend only (Vite dev server)
pnpm dev -c all               # frontend + all backends (gotdx + binance + baostock; mt5 / ths / usstock excluded)
pnpm dev -c gotdx baostock    # frontend + selected backends
pnpm dev -c mt5               # frontend + MT5 local terminal (Windows + logged-in MT5 terminal)
pnpm dev -c usstock           # frontend + US stock connector (requires Massive & Finnhub API keys)
pnpm dev -c tdx               # aliases supported (tdx / g / b / bnb / m / all)
pnpm dev -o                   # frontend + option service (collector loop + read-only HTTP :8095, not a connector)
pnpm dev -c binance -o        # frontend + selected connector + option service
pnpm dev -c all --lan         # same, dev server bound to 0.0.0.0 (LAN accessible)
```

`-o` starts the standalone option data service `KCQ-OptionData`: a collection loop (every 60 s) plus the data HTTP service (`:8095`, read-only market data + local network config API); it is not part of `-c` or `all`. After cloning, run `pnpm install --config.minimumReleaseAge=0 && pnpm build` in that directory. Connector egress (direct, environment variables, or a manual proxy) is configured through the connector network control API (`GET/PUT /api/v2/connector/network`) and persisted per service. The service reads `<KCQ-OptionData>/data` by default (override with `KCQ_DATA_ROOT`); the frontend connects to `http://localhost:8095` by default (override with `VITE_OPTION_DATA_URL`). Historical IV (`iv-history`) still requires a separate backfill; the collection loop does not generate it.

Common shorthands:

```bash
pnpm dev:all                  # frontend + all backends
pnpm dev:g                    # frontend + gotdx (Tongdaxin)
pnpm dev:b                    # frontend + BaoStock / TradingView
pnpm dev:bnb                  # frontend + Binance spot market data
pnpm dev:mt5                  # frontend + MT5 local terminal
pnpm dev:option               # frontend + option service
pnpm dev:lan:all              # frontend (0.0.0.0) + all backends
```

Parallel process logs stay in one terminal and are separated by colored source prefixes: `[vite]`, `[gotdx]`, `[binance]`, `[baostock]`, `[mt5]`, `[usstock]`, and `[option]`.

In Windows PowerShell, run `node scripts/dev.mjs -c gotdx` (or use the other `-c` arguments above) to finish shutdown logs before the next prompt after Ctrl+C. `pnpm dev` adds a pnpm process that also receives Ctrl+C; the child script cannot control when pnpm prints `[ELIFECYCLE]`.

Backend only (no frontend):

```bash
pnpm connector                # all backends (mt5 / ths / usstock excluded)
pnpm connector gotdx          # gotdx (Tongdaxin) :8080
pnpm connector binance        # binance (Binance spot K-line & trades) :8091
pnpm connector baostock       # BaoStock / TradingView :8000
pnpm connector mt5            # MT5 local terminal :8090 (Windows + logged-in MT5 terminal)
pnpm connector usstock        # US stock connector :8096 (requires MASSIVE_API_KEY & FINNHUB_API_KEY)
pnpm connector -o             # option service (collector + read-only HTTP) :8095 (not a connector)
```

For backend only with the same shutdown ordering, run `node scripts/start-connector.mjs gotdx`.

After `pnpm setup:backends`, no extra setup is needed. The dev server proxies `/api/stock` → `:8000` (Baostock-Tradingview-Connector) and `/api/public` → `:8080` (GoTDX-Connector).
