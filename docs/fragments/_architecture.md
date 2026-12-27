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

See [docs/architecture/architecture.md]({{root}}docs/architecture/architecture.md) for the full architecture document.
