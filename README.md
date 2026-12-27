<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/Pics/kcq-logo-horizontal-dark.svg" />
    <img src="docs/Pics/kcq-logo-horizontal.svg" alt="KLineChartQuant" width="640" />
  </picture>
</h1>


High-performance financial charting infrastructure with a single-frame generation time of just 2 ms, stable scrolling at 190–200 fps in a 200 Hz environment, a native AI-Native chart architecture, full-link ResizeObserver-driven crisp rendering, a QuickJS indicator runtime, and support for running scripts against the in-house KCQ financial analysis API to render indicators.


<div align="center">

English | [简体中文](README_CN.md)

</div>


<div align="center">

**Crisp Rendering · High Performance · Optimized Interaction · Mobile-Friendly**

[![npm version](https://img.shields.io/npm/v/@363045841yyt/klinechart.svg?style=flat&color=blue)](https://www.npmjs.com/package/@363045841yyt/klinechart) [![npm downloads](https://img.shields.io/npm/dm/@363045841yyt/klinechart.svg?style=flat&color=green)](https://www.npmjs.com/package/@363045841yyt/klinechart) [![license](https://img.shields.io/npm/l/@363045841yyt/klinechart.svg?style=flat&color=orange)](https://github.com/363045841/klinechart/blob/main/LICENSE) [![demo](https://img.shields.io/badge/Demo-Online-purple?style=flat)](https://363045841.github.io/KLineChartQuant/)

[![qq](https://img.shields.io/badge/QQ-672011965-blue?style=flat)](https://qm.qq.com/q/672011965) [![tg](https://img.shields.io/badge/Telegram-Join-26A5E4?style=flat&logo=telegram)](https://t.me/+1o-6B-wVRTU2MjQ9)

</div>

---


A lightweight financial K-line charting library focused on quantitative trading scenarios. **Agent is a first-class citizen** — supports AI Agent direct control of chart operations, providing TradingView-level interaction experience.

![KLineChartQuant workbench with BTCUSDT 5-minute candles and PVP volume profile overlays](docs/Pics/hero-workbench.webp)


## 🌙 Nightly Builds

[![nightly](https://img.shields.io/badge/Nightly-desktop-black?style=flat&logo=github)](https://github.com/363045841/KLineChartQuant/releases/tag/nightly)

Desktop installers — Windows (NSIS), Linux (AppImage), macOS 13+ (x64 / arm64) — and an Android APK are rebuilt every night from the latest `main` and published as a rolling pre-release. Desktop installers are unsigned and not notarized; the Android APK is signed and uses a separate package ID so it can coexist with the stable app. Use them for testing, not production.

[Latest nightly](https://github.com/363045841/KLineChartQuant/releases/tag/nightly) · [Build workflow](https://github.com/363045841/KLineChartQuant/actions/workflows/nightly.yml)


## 🤖 Agent-Native Architecture

KLineChartQuant treats the Agent as a first-class citizen of the chart, equal in standing to the human user. It is not a chat layer bolted on top: the Agent operates the chart through the same primitives as the UI, and the endpoints it acts on are exposed by the chart core itself.

- **The Agent is the user, and the user is the Agent**: The Agent is not a guest of the chart; it is an operator with the same standing as the person in front of the screen. Everything a user can do through the UI, the Agent can do through the same entry points, and vice versa. Equality of access is the design premise, not a toggle.

- **The Agent serves the chart, not a stream of text**: An embedded Agent exists to drive the chart the user is looking at, not to bury them in prose. Its output lands as real interaction on the surface the user sees—indicators, drawings, viewport changes—with conversation only as the means. The chart and its interaction remain the subject.

- **AI-Native architecture, not a parasitic layer**: Tools are woven into the chart API primitives as aspects rather than wrapped in a separate layer, so there is one implementation, naturally consistent state, and zero bridge overhead. Zed is the reference: its agent is built into the editor's own foundation (GPUI). VS Code is the counter-example: Copilot and Claude Code enter through the extension layer, where the Claude extension is essentially a GUI wrapper around an external CLI. The former makes the Agent native; the latter makes it parasitic.

- **The Agent pushes the architecture toward stability and efficiency**: Adding an Agent adds no architectural burden; it forces the architecture to be better. Because every capability must be exposed through a single API and unified primitives, state is consolidated into one source of truth and kept absolutely consistent—scattered state, derived copies, multi-write paths, parallel pipelines, and races cannot survive. The Agent and the user travel the same path, and that constraint settles into a more stable, testable chart core.

- **No blind use of MCP**: The project evolved through three stages—an early JSON-configuration approach, then MCP, and finally an AI-Native architecture. MCP demands an intermediate layer or DSL that spends tokens, loses information, and keeps a second copy of state that invades frontend logic. The current design drops the bridge entirely: tools register directly on the chart core, and a single call reaches the kernel.

- **The reactive kernel is the Agent's foundation**: StateKernel is the single source of truth—only actions may write, computed values derive automatically, and external consumers receive readonly signals, backed by batched atomic snapshots and frozen state. The kernel is zero-dependency, extremely light, and has controllable render timing. This lets the Agent share the user's exact state at near-zero cost and keeps tools a subset of actions rather than a parallel system.


## ✨ Core Features

- **Agent Native** - The chart core exposes its capabilities through a declarative tool catalog, and the Agent calls the same domain primitives as the UI. Tools are contract shells: one shared state, one execution path, no bridge layer
- **Script Indicators** - Write indicators in plain TypeScript. Sandboxed QuickJS execution with time and memory budgets, a built-in editor with completions and hover signatures, and plots that flow through the normal rendering chain
- **Crisp Rendering** - Full-chain ResizeObserver driven, physical pixel alignment, K-lines, wicks, and lines are sharp and clear on all DPR screens
- **Plugin Architecture** - Renderer plugin-based design, supporting dynamic registration, configuration, and lifecycle management
- **High Performance** - Smoothly handles tens of thousands of data points, no lag during zoom or pan; supports **190-200fps on 200Hz displays** with single-frame generation time as low as **2ms**
- **Multi-Backend Rendering** - Submit drawing primitives once, render via **WebGPU**, **WebGL**, or **Canvas2D**. WebGPU provides hybrid DOM canvas (no `compositeTo` copy), single-command-buffer-per-frame submission with 4x MSAA, and per-instance geometry caching via ResourceTable. Automatic fallback chain: WebGPU → WebGL → Canvas2D. Reaching **190fps on 200Hz displays** with per-frame GPU time under **1ms**
- **Optimized Interaction** - Stable zoom anchor, precise crosshair cursor, smooth drag
- **Mobile-Optimized Interaction** - Long-press crosshair for data exploration, tap to dismiss, slide to browse data without triggering chart scroll, gesture-based scroll mode
- **Multi-Symbol Comparison** - Supports unlimited number of instruments for trend comparison
- **Multi-Source Aggregation** - Supports aggregation and unification of multiple data sources
- **Batch Data Export** - Select a date range and export multiple stocks' K-line data into a single CSV file, with progress indication
- **Custom Tooltip** - Fully customizable tooltip via the `#kline-tooltip` slot, with engine-provided hover data, position, and styling


## ⚡ Performance

KLineChartQuant submits drawing primitives directly to Canvas2D, WebGL2 or WebGPU. The design target is **200 FPS (5 ms per frame)**; the chart shows measured frame generation time and its share of that budget.

Benchmark: 1180 × 640 viewport, DPR 2, 4× MSAA, 300–10,000 visible K-lines, three pooled rounds per scenario. NVIDIA GeForce RTX 4060 Laptop GPU, headless Chrome 155. Reproduce it with [`bench/`](bench/README.md).

![Frame generation time and frame budget share for 12 indicator lines across Canvas2D, WebGL2 and WebGPU, from 300 to 10,000 visible K-lines](docs/Pics/render-bench-local-promo.png)


## 📐 System Architecture

KLineChartQuant is a pnpm monorepo that publishes one product package, `@363045841yyt/klinechart`.
Everything below the UI is assembled by a **composition root** rather than imported as a ready-made
stack: the browser and the Node headless host wire the same framework-agnostic modules into two
different shapes. The browser mounts the chart and the Agent; `apps/server` wires only data,
calculation, alerts and scripts behind read-only HTTP endpoints — no chart, no renderer, no Agent.
The Agent drives the chart through a declarative tool catalog over the same primitives as the UI,
sharing one state source instead of a bridge.

```mermaid
flowchart TB
    subgraph web["① Web browser — top-level consumer"]
        UI["KlineWorkbench / UI"]
        WebRoot["provideBrowserAppRuntime<br/>Vue composition root"]
        Chart["ChartController → Chart<br/>Render pipeline → WebGPU / WebGL2 / Canvas2D"]
        AgentUI["Agent panel / client"]
    end

    subgraph node["② Node headless (apps/server) — top-level consumer"]
        HTTP["Read-only HTTP API<br/>bars · indicators · rules · triggers"]
        NodeRoot["composeRoot<br/>Node composition root"]
        Reader["IndicatorSeriesReader"]
    end

    subgraph shared["Shared modules assembled by both (core, framework-free)"]
        Runtime["MarketRuntime<br/>MarketDataService · CalculationHub<br/>DefinitionRegistry · MarketSessions"]
        AlertSvc["AlertService<br/>(no dedicated Worker)"]
        ScriptSvc["ScriptService<br/>definition registry · execution · compilation"]
    end

    subgraph threads["Threads / Workers"]
        AgentW["Agent Worker<br/>agent-host.worker · SharedWorker / DedicatedWorker"]
        CalcW["Script calculation Worker pool<br/>Web Worker / worker_threads · QuickJS"]
        CompW["Compiler Worker<br/>compiler.worker"]
    end

    subgraph conn["Market data backends (sibling repos)"]
        Go["GoTDX-Connector<br/>gotdx :8080"]
        Bn["Binance-Connector<br/>spot K-line / trades :8091"]
        Bs["Baostock-Tradingview-Connector<br/>BaoStock / TradingView :8000"]
        Mt["KCQ-MT5-connector<br/>MT5 (Exness) :8090"]
        Us["KCQ-USStocks-connector<br/>US stocks :8096"]
    end

    UI --> WebRoot
    WebRoot --> Runtime
    WebRoot --> AlertSvc
    WebRoot --> ScriptSvc
    WebRoot --> Chart
    AgentUI -->|"MessagePort"| AgentW
    AgentW -->|"tool catalog (same primitives as UI)"| Chart

    HTTP --> NodeRoot
    NodeRoot --> Runtime
    NodeRoot --> AlertSvc
    NodeRoot --> ScriptSvc
    NodeRoot --> Reader

    ScriptSvc -->|"register definitions"| Runtime
    ScriptSvc --> CalcW
    CalcW --> CompW
    AlertSvc -->|"consumes CalculationHub"| Runtime
    Chart -->|"consumes CalculationHub"| Runtime
    Reader -->|"preview calculation"| Runtime

    Go -->|market data| Runtime
    Bn -->|market data| Runtime
    Bs -->|market data| Runtime
    Mt -->|"market data + SSE"| Runtime
    Us -->|"market data + SSE"| Runtime
```

> Edge convention: composition root → module means "assembles"; module → Worker means "owns a
> thread"; backend → runtime means data flows in.

<details>
<summary>Module responsibilities</summary>

- **Browser composition root** — `provideBrowserAppRuntime` creates one app-wide `MarketRuntime`,
  `AlertService` (browser store) and `ScriptService`; the workbench mounts `ChartController`.
- **Node composition root** — `composeRoot` wires providers, `MarketRuntime`, `AlertService`
  (SQLite), `ScriptService` and `IndicatorSeriesReader` behind read-only HTTP endpoints. No chart.
- **Core engine** — headless chart engine + `ChartController`; depends on no UI framework.
- **Chart assembly** — `createChartController` mounts the DOM and delegates to the `Chart` facade,
  which assembles `StateKernel`, viewport, panes, renderer host and plugins; only the browser
  consumer mounts it.
- **MarketRuntime / StateKernel** — shared single source of truth: `MarketDataService` +
  `CalculationHub` + `DefinitionRegistry` + `MarketSessionRegistry`, plus the chart's reactive
  `StateKernel` (readonly signals for reads, actions for writes, `computed()` for derivation).
- **Rendering** — browser only: submit primitives once, render via WebGPU / WebGL2 / Canvas2D with
  automatic fallback (WebGPU → WebGL → Canvas2D).
- **Data layer** — shared `MarketDataService` + incremental buffers + fetch scheduler;
  multi-source aggregation (gotdx / BaoStock / TradingView / MT5 / THS / mock), Binance Spot K-lines and trades,
  and option data (`option-data`: chain / metrics / IV history, no K-lines).
- **Plugin subsystem** — PluginHost / HookSystem / EventBus / RendererPluginManager;
  indicators and drawing tools plug in as Scene Layers.
- **Workers** — the Agent lives in a browser Worker: a `SharedWorker` when available (one per origin), falling back to a page-owned `DedicatedWorker` in hosts such as mobile WebView (settings and sessions in IndexedDB). Script indicators run in a script Worker pool (Web Worker in the browser,
  `worker_threads` in Node) with a separate compiler Worker. **Alerts have no dedicated worker**:
  `AlertService` consumes the shared `CalculationHub`; script-defined alerts execute on the script
  Worker pool through that hub.
- **Agent Native** — the panel talks to the Agent host worker over a MessagePort (or equivalent worker channel) and invokes the
  core's tool catalog through the same domain primitives the UI uses; no state bridge.

</details>

See [docs/architecture/architecture.md](docs/architecture/architecture.md) for the full architecture document.


## 📜 Script Indicators

Indicators can be written as plain TypeScript instead of being compiled ahead of time. A script is one file that declares a single indicator through `defineIndicator`; the engine compiles it once, then runs it bar by bar and collects Plot points. Scripts are data-source and render agnostic — the host supplies the bars, the chart adapter renders the result.

```js
defineIndicator({
  version: 2,
  name: 'OC Average',
  position: Position.sub,
  onBar() {
    plot.Line((open + close) / 2, 'oc-average')
  },
})
```

<details>
<summary>Full example: Volume Tide</summary>

```js
defineIndicator({
  version: 2,
  name: 'Volume Tide',
  position: Position.sub,
  onBar() {
    const RED = '#F08080'
    const RED_LIGHT = 'rgba(240, 128, 128, 0.5)'
    const RED_LIGHTER = 'rgba(240, 128, 128, 0.15)'
    const GREEN = '#008000'
    const GREEN_LIGHT = 'rgba(0, 128, 0, 0.5)'
    const GREEN_LIGHTER = 'rgba(0, 128, 0, 0.1)'
    const GRAY_LIGHTER = 'rgba(128, 128, 128, 0.15)'

    const barUp = ta.rising(close, 1)
    const barDn = ta.falling(close, 1)
    const volumeChange = ta.change(volume)

    const volumeColor = barUp
      ? RED_LIGHTER
      : barDn ? GREEN_LIGHTER : GRAY_LIGHTER

    plot.Columns(volume, 'Volume columns', {
      color: volumeColor,
    })

    const volumeChangeColor = barUp
      ? (volumeChange > 0 ? RED : RED_LIGHT)
      : barDn
        ? (volumeChange > 0 ? GREEN : GREEN_LIGHT)
        : Color.gray

    plot.Histogram(volumeChange, 'Volume change columns', {
      color: volumeChangeColor,
      size: 12,
    })

    plot.Line(0, 'Zero line', {
      color: Color.gray,
    })
  },
})
```

</details>

<details>
<summary>Script globals and plotting reference</summary>

Everything a script needs is injected as a global before it runs:

| Global | Meaning |
| --- | --- |
| `open` `high` `low` `close` `volume` `time` | price series; `close` reads the current bar, `close[1]` one bar back |
| `input.int` `input.float` `input.bool` `input.string` | declare a parameter at the top level of `onBar`; the variable reads back the user's value |
| `plot.Line` `plot.LineBR` `plot.StepLine` `plot.StepLineBR` `plot.Columns` `plot.Histogram` `plot.Point` `plot.Shape` `plot.Char` `plot.Arrow` | emit plot points; the method name selects the shape; each returns a handle |
| `plot.Candle` `plot.Bar` | emit candles or OHLC bars from four prices; candles support separate body, wick, and border colors; return `void` |
| `fill(from, to, color, title, options?)` | fill the area between two plots; `from` / `to` are handles returned by `plot.*` |
| `ta` | built-in technical analysis library |
| `Position` | `Position.main` or `Position.sub` |
| `Color` | common Material 400 colors, or pass any CSS color string |
| `defineIndicator` / `defineLibrary` / `importLibrary` | declare the indicator, declare a library, use a library |

`defineIndicator` also accepts an optional `title` for the long name and an optional `info` for the description shown in the indicator picker; `name` remains the stable identity and short label.

`plot.Line` connects valid points across `null` or `NaN` gaps, like Pine's `plot.style_line`. Use `plot.LineBR` to break the line at gaps, like `plot.style_linebr`. Both accept the same color, size, dash, and offset options and return handles for `fill`. Existing scripts that require gaps to break the line should use `plot.LineBR`.

`plot.StepLine` draws steps with vertical transitions halfway between valid points and connects across gaps. `plot.StepLineBR` breaks at gaps. They correspond to Pine's `plot.style_stepline` and `plot.style_steplinebr`, accept the same options as lines, and return handles for `fill`.

Trend calculations live in `ta`: `ta.atr(length)` returns Wilder ATR, and `ta.supertrend(multiplier, atrPeriod)` returns `[trend, direction]` series. Direction is `-1` for up and `1` for down; both series are `NaN` during warm-up. Supertrend preserves the previous core indicator's initial up direction. The built-in `SuperTrend` script uses these results with two `plot.LineBR` calls.

`ta.macd(source, fastLength, slowLength, signalLength)` returns `[DIF, DEA, DIF-DEA]` series. Its EMAs use the first valid value as their seed, matching the previous core MACD; regular `ta.ema` retains its full-window seed. The built-in `MACD` script uses defaults 12/26/9, doubles the histogram, and colors columns by sign and momentum. Values start at the first valid input; the migrated script supports K-line charts.

Parameters are plain `const` declarations, so the variable name is the parameter identity — no `inputs` block and no `params` object:

```js
onBar() {
  const period = input.int(20, { title: 'Period', min: 1 })
  const type = input.string('SMA', { options: ['SMA', 'EMA'] })
  plot.Line(type === 'SMA' ? ta.sma(close, period) : ta.ema(close, period), 'ma')
}
```

The built-in `ta` library covers `sma`, `ema`, `rma`, `swma`, `alma`, `wma`, `vwma`, `rsi`, `highest`, `lowest`, `highestBars`, `lowestBars`, `stoch`, `cmo`, `linreg`, `crossover`, `crossunder`, `rising`, `falling` and `change`. `highestBars` / `lowestBars` return negative bar offsets (0 is the current bar) and resolve ties to the earliest bar, matching Pine. User libraries use the same `defineLibrary` call and join the same global namespace.

</details>

- **Sandboxed execution** - Scripts run in an embedded QuickJS runtime with per-run time and memory budgets, so a runaway script fails instead of hanging the host
- **No future data** - History that is not yet available reads as `NaN`; a script can never look ahead
- **Real editor** - The chart ships a CodeMirror-based script editor with completions, hover signatures, and signature help generated from the same declarations the compiler uses
- **Same rendering path** - Plots flow through the engine's normal Plot, axis, and legend chain, so script indicators behave exactly like built-in ones

In `KlineWorkbench`, open the code editor to create, run and add scripts to the chart. The product owns the script service and registers built-in scripts automatically; no separate script package installation is needed. Set `scripts` to `false` before mounting to disable scripting and hide its editor entry.

See the [script docs](packages/script/docs/indicator.md) for the full declaration reference, [libraries](packages/script/docs/library.md), and the [generated API reference](docs/script/api/index.md).


## 📡 Data Sources

KLineChart requires a market data backend. Supported data sources:

| Data Source | Description | Docs |
|---|---|---|
| `gotdx` | Tongdaxin (GOTDX) quotes: A-share / futures / MAC, served by `GoTDX-Connector` | [GoTDX-Connector](docs/data-sources/klinechartquantgo.zh-CN.md) |
| `binance` | Binance Spot K-lines and real tick-by-tick trades (footprint / order-flow), served by `Binance-Connector` | [Binance-Connector](https://github.com/363045841/Binance-Connector) |
| `baostock` | BaoStock A-share daily / weekly / monthly & minute K-lines, served by `Baostock-Tradingview-Connector` | [BaoStock](docs/data-sources/baostock.zh-CN.md) |
| `tradingview` | TradingView global instruments, served by `Baostock-Tradingview-Connector` | [BaoStock](docs/data-sources/baostock.zh-CN.md) |
| `mt5` | MT5 (Exness) local terminal: forex / metals / crypto CFDs, served by `KCQ-MT5-connector` | [MT5](docs/data-sources/mt5.zh-CN.md) |
| `ths` | Tonghuashun (THS) daily K-lines: A-share / index / ETF / futures / options, requires API Key, served by `KCQ-THS-connector` | [THS](docs/data-sources/ths.zh-CN.md) |
| `usstock` | US stocks: Finnhub trade-aggregated realtime minutes + Massive historical minutes & daily bars, covering minute and D/W/M K-lines, requires Massive and Finnhub API keys, regular session only, unadjusted, served by `KCQ-USStocks-connector` | [US Stocks](docs/data-sources/usstock.zh-CN.md) |
| `option-data` | Deribit / Binance options: raw chain, aggregate levels (flip / walls / max pain / net GEX / expected-move bands / 25Δ skew) and historical IV, served by `KCQ-OptionData` on `:8095` (`-o`, not a connector, no K-lines) | [Option Data](docs/data-sources/option-data.zh-CN.md) |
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


## 🖥️ Headless Node Host

The same runtime runs in Node without a browser: market data, indicator definitions, calculation, alerts and scripts. `apps/server` owns one `MarketRuntime` and exposes read-only HTTP endpoints; it creates no chart or renderer.

```bash
pnpm --filter @363045841yyt/klinechart-server... build

node apps/server/dist/main.js \
  --port=8787 \
  --db=./data/state.db \
  --scripts=./data/node-scripts \
  --script-base=./data/base-scripts \
  --workers=4 \
  --sources=binance \
  --max-logs=1000
```

`--scripts` and the optional `--script-base` are read once at startup; every `.ts` file is compiled through the same `ScriptService` and registered in the shared definition registry. Duplicate script names — including built-ins — abort startup instead of silently replacing a definition. Use `--sources` to enable the connectors you need; each connector must already be running.

Read-only endpoints: `GET /health`, `/rules`, `/triggers`, `/instruments`, `/bars`, `/indicators`, plus `POST /indicators/series` to compute one indicator series over the shared runtime.

See [apps/server/README.md](apps/server/README.md) for every flag and the script directory layout; request and response shapes are typed in `apps/server/src/http/server.ts` and `apps/server/src/http/handlers.ts`.


## 🚀 Quick Start

### 1. Install

The product is one package. `vue` is the only peer dependency; the chart engine, Agent runtime, script engine, editor page, Web Workers, public types, stylesheet, and license notices are all inside the tarball.

```bash
pnpm add @363045841yyt/klinechart vue
# npm install @363045841yyt/klinechart vue
# yarn add @363045841yyt/klinechart vue
```

No `@363045841yyt/klinechart-*` internal package is published or needs to be installed. While v0.11 is in alpha, install the `alpha` dist-tag (`pnpm add @363045841yyt/klinechart@alpha vue`) or pin an exact version.

Import the product stylesheet once in your app entry:

```ts
import '@363045841yyt/klinechart/style.css'
```

### 2. Mount the workbench

```vue
<script setup lang="ts">
import { createPersistedMarketDataHost, KlineWorkbench, provideBrowserAppRuntime } from '@363045841yyt/klinechart'
import { onScopeDispose } from 'vue'

const host = createPersistedMarketDataHost()
provideBrowserAppRuntime(host.context, true, console.error)
onScopeDispose(host.dispose)
</script>

<template>
  <div style="height: 700px">
    <KlineWorkbench />
  </div>
</template>
```

The workbench fills its container (`width/height: 100%`), so the host element must have an explicit size.

- The application root calls `provideBrowserAppRuntime` once. Its second argument controls whether to start the script service. A workbench can hide its script editor and Agent panel with the `scripts` and `agent` props.
- `chart` forwards chart configuration (axes, toolbar, `settings.theme`, `settings.rendererBackend`, …).
- `initialAgentPanelOpen` controls whether the Agent drawer starts open.
- Builtin script indicators are prepared before the chart mounts; the editor page and its language service load only when the editor is opened.
- Advanced Agent APIs live in the same package at `@363045841yyt/klinechart/agent`.

### 3. Provide market data

The chart never accepts a bar array. Implement `MarketDataSource`, register it on a host you own, and pass that host to the workbench.

<details>
<summary>Full MarketDataSource example</summary>

```ts
import {
  InstrumentType,
  KLineAdjustment,
  KLinePeriod,
  createMarketDataHost,
  type DataSourceInstrument,
  type HistoryRequest,
  type MarketDataSource,
  type StreamTransport,
} from '@363045841yyt/klinechart'

// `api` and `toInstrument` are your backend adapter and payload mapping (HTTP, WebSocket, file reader, database, …).
const instrument: DataSourceInstrument = {
  id: 'BTCUSDT',
  symbol: 'BTCUSDT',
  name: 'Bitcoin / USDT',
  exchange: 'BINANCE',
  instrumentType: InstrumentType.Crypto,
  timezone: 'UTC',
  capabilities: {
    bars: { periods: [KLinePeriod.Min1, KLinePeriod.Daily], adjustments: [KLineAdjustment.None] },
  },
}

const source: MarketDataSource = {
  id: 'binance',
  name: 'Binance Spot',
  capabilities: {
    instrumentTypes: [InstrumentType.Crypto],
    bars: { periods: [KLinePeriod.Min1, KLinePeriod.Daily], adjustments: [KLineAdjustment.None] },
  },
  instruments: {
    // Powers the symbol picker and instrument switching.
    async search(query) {
      const matches = await api.searchSymbols(query.keyword, query.limit, query.signal)
      return matches.map(toInstrument)
    },
    // Resolves the stable id back to identity and capabilities.
    async resolve(id, signal) {
      return toInstrument(await api.getSymbol(id, signal))
    },
  },
  bars: {
    // History pages: `beforeTimestamp` is an exclusive upper bound, omitted means the newest page.
    async fetch(request: HistoryRequest) {
      const page = await api.getKlines({
        symbol: request.instrument.id,
        period: request.period,
        before: request.beforeTimestamp,
        limit: request.limit,
        signal: request.signal,
      })
      return { bars: page.bars, olderData: page.olderData }
    },
  },
  // Optional live channels: each key is a channel; a missing key means unsupported.
  streams: {
    // A one-shot transport; the chart owns connect and reconnect.
    bars(request, handlers): StreamTransport {
      let seq = 0
      const socket = api.subscribeBars(request.instrumentIds, request.period, {
        onBar: (instrumentId, bar, state) =>
          handlers.onFrame({
            type: 'bar',
            seq: seq++,
            ts: Date.now(),
            instrumentId,
            state,
            bar,
          }),
        onSnapshot: (instrumentId, bars) =>
          handlers.onFrame({ type: 'snapshot', seq: seq++, ts: Date.now(), instrumentId, bars }),
        onClose: (message) => handlers.onClose({ retryable: true, message }),
      })
      return {
        open() {
          handlers.onOpen()
        },
        close() {
          socket.close()
        },
      }
    },
  },
}
```

</details>

After implementing the source, create a host and register it:

```ts
import { createMarketDataHost } from '@363045841yyt/klinechart'

const host = createMarketDataHost()
const unregister = host.registerDataSource(source)
```

Provide the registered host at the application root and pass the selected instrument to the workbench:

```vue
<script setup lang="ts">
import { KlineWorkbench, provideBrowserAppRuntime } from '@363045841yyt/klinechart'

provideBrowserAppRuntime(host, true, console.error)
const instrument = { source: 'binance', id: 'BTCUSDT' }
</script>

<template>
  <div style="height: 700px">
    <KlineWorkbench
      :instrument="instrument"
      period="D"
    />
  </div>
</template>
```

<details>
<summary>Data contract details</summary>

- `bars.fetch` returns `{ bars, olderData }`. Bars are UTC-millisecond OHLCV entries in ascending order; `beforeTimestamp` is an exclusive bound and `limit` is the requested page size.
- `olderData` is `available`, `exhausted`, or `unknown`. Declare it explicitly — an empty array is not a substitute for “no more history”.
- `streams.bars(request, handlers)` is a one-shot transport: `open` / `close` plus `onOpen` / `onFrame` / `onClose`. The chart owns connect, reconnect and liveness; the source never implements retry.
- Frames follow V1.1: `hello / snapshot / bar / quote / status / ping / error`, one envelope `{ type, seq, ts }`; delta frames carry `state: 'forming' | 'closed'` and never rely on paired arrival.
- Live K-line capability is determined by whether `streams.bars` exists; `capabilities` does not repeat it.
- `instrument` and `period` are controlled props: change them to switch the series.
- The host belongs to your app. `unregister()` removes one source and `host.dispose()` releases everything; unmounting the workbench does not dispose the host.
- For local development without a backend, register the built-in mock instead: `host.registerDataSource(createMockDataSource())` (MOCK). The default context already contains it, so do not register it twice.

</details>

The complete contract, including footprint, time-share, and trading-calendar interfaces, is documented in the [data source API](docs/market-data/data-source-api.md).

### License

The complete product includes AGPL-3.0-or-later script modules and is distributed under AGPL-3.0-or-later. Individual Apache-2.0 modules retain their original licenses; module and third-party notices ship with the package.


### 4. (Optional) Add AI Agent Control

`KlineWorkbench` ships the Agent panel. The chart core exposes its domain capabilities through a
declarative tool catalog over the same primitives, and the Agent calls the same primitives as the
UI: one shared state, one execution path, no MCP bridge, no side-channel state. Advanced Agent APIs
live in the same package at `@363045841yyt/klinechart/agent`.


## 📖 More Documentation

- [Rendering Pipeline](docs/rendering/rendering-pipeline.md) - Current paint path: FrameTransaction, Scene/Layer, Renderer backends
- [Script Indicators](packages/script/docs/indicator.md) - Declaring an indicator in TypeScript: inputs, Plot API, libraries


## 📋 Component Props

`KlineWorkbench` is the only published component. Its own props control feature switches and
data selection; chart configuration belongs in the `chart` object, which the workbench forwards
to the chart component.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `agent` | `boolean` | `true` | Show the Agent panel; `false` skips creating the browser Agent host |
| `scripts` | `boolean` | `true` | Load built-in script indicators and the alert panel; `false` skips creating the script Worker pool |
| `initialAgentPanelOpen` | `boolean` | `false` | Whether the Agent panel starts expanded |
| `agentContextActive` | `boolean` | `true` | Whether this workbench is the active chart tab that writes to the Agent context |
| `instrument` | `{ source: string; id: string }` | — | Source id + stable instrument id |
| `period` | `KLinePeriod` | — | Initial K-line period |
| `restoreLayout` | `boolean` | `true` | Restore the active layout from storage on mount |
| `layoutStorageId` | `string` | — | Stable layout-archive identity; use one per tab |
| `chart` | chart config (see below) | — | Chart options forwarded to the chart component |

<details>
<summary><code>chart</code> options</summary>

`chart` accepts the chart component's props except `runtime`, `scriptsEnabled` and `symbols`,
which the workbench supplies itself. Commonly used options:

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `settings` | `Partial<ChartSettings>` | — | Chart settings, e.g. `theme` (`'light' \| 'dark' \| 'auto'`) and `rendererBackend` (`'webgl' \| 'webgpu' \| 'canvas'`) |
| `timezone` | `string` | `'Asia/Shanghai'` | Time zone for date/time display |
| `yPaddingPx` | `number` | `20` | Y-axis padding in pixels |
| `minKWidth` | `number` | `1` | Minimum K-line width (logical pixels) |
| `maxKWidth` | `number` | `200` | Maximum K-line width (logical pixels) |
| `rightAxisWidth` | `number` | `0` | Right price axis width |
| `leftAxisWidth` | `number` | `0` | Left price axis width (`0` = hidden) |
| `bottomAxisHeight` | `number` | `24` | Bottom time axis height |
| `priceLabelWidth` | `number` | `60` | Extra price-label width for the change percentage |
| `zoomLevels` | `number` | `80` | Total number of zoom levels |
| `initialZoomLevel` | `number` | `3` | Initial zoom level (1 ~ zoomLevels) |
| `indicators` | `ReadonlyArray<{ definitionId, enabled, params? }>` | — | Controlled indicator instance list |
| `legend` | `LegendOptions` | — | Main-chart legend configuration |

</details>

<details>
<summary>Events and exposed handle</summary>

| Event | Payload | Description |
|-------|---------|-------------|
| `controller-ready` | `ChartController` | Fired once the chart controller is available |
| `theme-change` | `'light' \| 'dark'` | Fired when the effective theme changes |
| `error` | `Error` | Fired for a captured component error |

A template ref on `KlineWorkbench` exposes `getController(): ChartController | null`.

</details>


## 🗺️ Roadmap

<details>
<summary>Completed and planned items</summary>

- [x] v0.10: AI-native chart support
- [x] K-line zoom anchor stability, improved zoom feel
- [x] Right axis detached from scroll container, completely solving clipping issues
- [x] Blank area drawing support
- [x] Limit vertical pan range to prevent viewport from leaving data
- [x] Drawing system
- [x] Right axis zoom
- [x] Latest price line and right axis label style optimization
- [x] Area primitive tools and rendering
- [x] More advanced drawing tools
- [x] Support for minute, multi-day, monthly, and yearly K-line display
- [ ] Support convert the drawing to quant code

</details>


## 📦 Package

`@363045841yyt/klinechart` is the only published package. The engine, Agent runtime, script engine,
editor page, and every other monorepo module ship inside it and are not published separately.

| Package | Description | npm |
|---------|-------------|-----|
| `@363045841yyt/klinechart` | Vue 3 product: `KlineWorkbench`, `useChart`, and the full chart engine | [npm](https://www.npmjs.com/package/@363045841yyt/klinechart) |


## 🚀 What's New

<details>
<summary>Release highlights</summary>

- **v0.11**
  - **Agent Runtime** - A bundled Agent runtime with OpenAI protocol support, driving the chart through the same `@tool` primitives the UI uses, plus `@tool` registration, drawing Agent tools, and a shared web/Electron Agent workspace
  - **Script Indicator Engine** - One plain TypeScript file per indicator, executed in a sandboxed QuickJS runtime under time and memory budgets; built-in CodeMirror editor, a `ta` technical-analysis library, and user libraries; plots flow through the normal rendering chain, so a script indicator behaves exactly like a built-in one
  - **Drawing** - Sub-pane and timeshare drawing with workspace isolation, multi-select and batch editing, blank-area anchors, inline text editing, marquee group drag, and configurable labels
  - **Timeshare and Workspaces** - Five-day timeshare, native timeshare indicators, and persistent view workspaces
  - **Rendering** - WebGL rendering directly on the visible canvas
- **v0.10** Reworked the data layer around a unified MarketDataProvider, added multi-day timeshare, a unified indicator query pipeline shared by charts and Agents, Fibonacci/rectangle/arrow annotation tools, and promoted comparison to a first-class chart mode. Aligned the Vue/React/Angular bindings with the unified provider contract and shipped multiple rendering and state-consistency fixes.
- **v0.9.0** Self-developed Core-layer reactive state model migration, timing issues eliminated
- **v0.9.0** Single-path Scene renderer + WebGPU backend (hybrid DOM canvas, no compositeTo), FrameTransaction reactivity, device-lost recovery, auto-fallback WebGPU → WebGL → Canvas2D
- **v0.8** Symbol comparison, multi-source data aggregation
- **v0.7** Renderer registration chain AOP refactoring with decorator syntax, monorepo split, Vue/React bindings (experimental), standalone core package, tokenized color system
- **v0.6.10** Unified WebGL rendering context sharing for all panes, plus sub-pane lifecycle refactoring — centralized pane instance management via SubPaneManager with first-class paneId identity
- **v0.6.6** Comprehensive rendering optimizations: batched price-to-Y calculations, cached tick positions and geometry, optimized month-key operations; achieves stable **190-200fps on 200Hz displays** with frame generation time down to **2ms**
- **v0.6.3** WebGL rendering for K-lines, volume bars, and MACD bars; significant performance boost across the board
- **v0.6.1** Dual-layer canvas architecture: Main + Overlay separation with UpdateLevel filtering, achieves stable **180fps with low jitter on 200Hz displays**
- **v0.6.0** Stateless indicator pipeline: MA/BOLL/EXPMA/ENE/RSI/CCI/STOCH/MOM/WMSR/KST/FASTK now use unified Calculator → Scheduler → StateStore → Renderer architecture for better performance and maintainability
- **v0.5.6** Logarithmic price axis with evenly distributed grid lines at pixel level
- **v0.5.2** Advanced drawing tools: parallel channel, regression channel, smooth top/bottom, and non-intersecting channel
- **v0.5.0** Complete drawing tool system, supporting line, rectangle, text drawing and style editing
- **v0.4** Modern UI, left toolbar, right axis optimization, TradingView-style zoom feel

</details>


## Product license

The complete Vue workbench is distributed under [AGPL-3.0-or-later](packages/vue/LICENSE). Individual Apache-2.0 modules retain their original licenses. The product includes module and third-party license notices.

