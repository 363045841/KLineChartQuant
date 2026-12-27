## 📐 系统架构

KLineChartQuant 是一个 pnpm monorepo，只发布一个产品包 `@363045841yyt/klinechart`。UI 之下的全部模块都由**组合根装配**而来，而不是作为成品栈直接 import：浏览器与 Node 无头宿主装配同一批与框架无关的模块，但拼出的形状不同。浏览器挂载图表与 Agent；`apps/server` 只在只读 HTTP 接口后装配行情、计算、警报与脚本——没有图表、没有渲染器、没有 Agent。Agent 通过声明式工具目录调用与 UI 相同的领域原语驱动图表，共享同一状态源，而非桥接层。

```mermaid
flowchart TB
    subgraph web["① Web 浏览器（顶层消费者）"]
        UI["KlineWorkbench / UI"]
        WebRoot["provideBrowserAppRuntime<br/>Vue 组合根"]
        Chart["ChartController → Chart<br/>渲染管线 → WebGPU / WebGL2 / Canvas2D"]
        AgentUI["Agent 面板 / 客户端"]
    end

    subgraph node["② Node 无头（apps/server，顶层消费者）"]
        HTTP["只读 HTTP 接口<br/>bars · indicators · rules · triggers"]
        NodeRoot["composeRoot<br/>Node 组合根"]
        Reader["IndicatorSeriesReader"]
    end

    subgraph shared["两者共同装配的共享模块（core，框架无关）"]
        Runtime["MarketRuntime<br/>MarketDataService · CalculationHub<br/>DefinitionRegistry · MarketSessions"]
        AlertSvc["AlertService<br/>（无独立 Worker）"]
        ScriptSvc["ScriptService<br/>定义注册 · 执行 · 编译"]
    end

    subgraph threads["线程 / Workers"]
        AgentW["Agent Worker<br/>agent-host.worker · SharedWorker / DedicatedWorker"]
        CalcW["脚本计算 Worker 池<br/>Web Worker / worker_threads · QuickJS"]
        CompW["编译 Worker<br/>compiler.worker"]
    end

    subgraph conn["行情后端（仓库外平级目录）"]
        Go["GoTDX-Connector<br/>gotdx :8080"]
        Bn["Binance-Connector<br/>现货 K 线 / 逐笔成交 :8091"]
        Bs["Baostock-Tradingview-Connector<br/>BaoStock / TradingView :8000"]
        Mt["KCQ-MT5-connector<br/>MT5（Exness）:8090"]
        Us["KCQ-USStocks-connector<br/>美股逐笔聚合 :8096"]
    end

    UI --> WebRoot
    WebRoot --> Runtime
    WebRoot --> AlertSvc
    WebRoot --> ScriptSvc
    WebRoot --> Chart
    AgentUI -->|"MessagePort"| AgentW
    AgentW -->|"工具目录（与 UI 同原语）"| Chart

    HTTP --> NodeRoot
    NodeRoot --> Runtime
    NodeRoot --> AlertSvc
    NodeRoot --> ScriptSvc
    NodeRoot --> Reader

    ScriptSvc -->|"注册定义"| Runtime
    ScriptSvc --> CalcW
    CalcW --> CompW
    AlertSvc -->|"消费 CalculationHub"| Runtime
    Chart -->|"消费 CalculationHub"| Runtime
    Reader -->|"预览计算"| Runtime

    Go -->|行情数据| Runtime
    Bn -->|行情数据| Runtime
    Bs -->|行情数据| Runtime
    Mt -->|"行情数据 + SSE"| Runtime
    Us -->|"行情数据 + SSE"| Runtime
```

> 箭头约定：组合根指向模块表示「装配」；模块指向 Worker 表示「线程归属」；后端指向运行时表示数据流入。

<details>
<summary>模块职责</summary>

- **浏览器组合根** — `provideBrowserAppRuntime` 创建应用级唯一的 `MarketRuntime`、`AlertService`（浏览器存储）与 `ScriptService`；工作台挂载 `ChartController`。
- **Node 组合根** — `composeRoot` 在只读 HTTP 接口后装配 Provider、`MarketRuntime`、`AlertService`（SQLite）、`ScriptService` 与 `IndicatorSeriesReader`。没有图表。
- **核心引擎** — 无头图表引擎 + `ChartController`，不依赖任何 UI 框架。
- **图表装配** — `createChartController` 挂载 DOM 并委托给 `Chart` 门面，后者装配 `StateKernel`、视口、pane、渲染器宿主与插件；只有浏览器消费者会挂载它。
- **MarketRuntime / StateKernel** — 共享单一事实源：`MarketDataService` + `CalculationHub` + `DefinitionRegistry` + `MarketSessionRegistry`，以及图表的响应式 `StateKernel`（只读信号读、action 写、`computed()` 派生）。
- **渲染** — 仅浏览器：图元一次提交，WebGPU / WebGL2 / Canvas2D 三后端渲染，自动降级（WebGPU → WebGL → Canvas2D）。
- **数据层** — 统一 `MarketDataService` + 增量缓冲 + 拉取调度；多数据源聚合（gotdx / BaoStock / TradingView / MT5 / THS / mock）、Binance 现货 K 线 / 逐笔成交，以及期权数据（`option-data`：原始链 / 分析聚合位 / 历史波动率，不提供 K 线）。
- **插件子系统** — PluginHost / HookSystem / EventBus / RendererPluginManager；指标、标记、画图以 Scene Layer 形式接入。
- **Workers** — Agent 住在浏览器 Worker 中：有 SharedWorker 时用每 origin 单例的 `SharedWorker`，没有时（如移动端 WebView）回退到当前页面专属的 `DedicatedWorker`（设置与会话存于 IndexedDB）。脚本指标在脚本 Worker 池执行（浏览器为 Web Worker、Node 为 `worker_threads`），编译另有一条 Worker。**警报没有独立 Worker**：`AlertService` 消费共享的 `CalculationHub`；脚本警报经该中枢落到脚本 Worker 池执行。
- **Agent 原生** — 面板通过 MessagePort（或等价 Worker 通道）与 Agent 宿主 Worker 通信，经与 UI 相同的领域原语调用核心工具目录，无状态桥接。

</details>

完整架构文档见 [docs/architecture/architecture.md]({{root}}docs/architecture/architecture.md)。
