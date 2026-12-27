<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/Pics/kcq-logo-horizontal-dark.svg" />
    <img src="docs/Pics/kcq-logo-horizontal.svg" alt="KLineChartQuant" width="640" />
  </picture>
</h1>


高性能金融图表基础设施，单帧生成时间仅需 2 ms，200 hz 环境下稳定滚动 190-200 fps，原生 AI-Native 图表架构，全链路 ResizeObserver 驱动清晰渲染，QuickJS 指标运行环境，支持自研 KCQ 金融分析 API 运行脚本实现指标渲染。


<div align="center">

[English](README.md) | 简体中文

</div>


<div align="center">

**渲染清晰 · 高性能 · 交互优化 · 移动端友好**

[![npm version](https://img.shields.io/npm/v/@363045841yyt/klinechart.svg?style=flat&color=blue)](https://www.npmjs.com/package/@363045841yyt/klinechart) [![npm downloads](https://img.shields.io/npm/dm/@363045841yyt/klinechart.svg?style=flat&color=green)](https://www.npmjs.com/package/@363045841yyt/klinechart) [![license](https://img.shields.io/npm/l/@363045841yyt/klinechart.svg?style=flat&color=orange)](https://github.com/363045841/klinechart/blob/main/LICENSE) [![demo](https://img.shields.io/badge/Demo-在线体验-purple?style=flat)](https://363045841.github.io/KLineChartQuant/)

[![qq](https://img.shields.io/badge/QQ-672011965-blue?style=flat)](https://qm.qq.com/q/672011965) [![tg](https://img.shields.io/badge/Telegram-加入群组-26A5E4?style=flat&logo=telegram)](https://t.me/+1o-6B-wVRTU2MjQ9)

</div>

---


轻量级金融 K 线图表库，专注量化交易场景。**Agent 是一等公民** — 支持 AI Agent 直接控制图表操作，提供 TradingView 级别的交互体验。

![KLineChartQuant 工作台展示 BTCUSDT 5 分钟 K 线与 PVP 成交量分布](docs/Pics/hero-workbench.webp)


## 🌙 每夜构建

[![nightly](https://img.shields.io/badge/Nightly-每夜构建-black?style=flat&logo=github)](https://github.com/363045841/KLineChartQuant/releases/tag/nightly)

桌面安装包（Windows NSIS、Linux AppImage、macOS 13+ 的 x64 / arm64）与 Android APK 每晚会从最新的 `main` 重新构建，发布为滚动预发布。桌面安装包未签名、未公证；Android APK 使用固定签名且包名独立，均可与正式版共存。只用于测试，不要用于生产环境。

[最新每夜构建](https://github.com/363045841/KLineChartQuant/releases/tag/nightly) · [构建工作流](https://github.com/363045841/KLineChartQuant/actions/workflows/nightly.yml)


## 🤖 Agent 原生架构

KLineChartQuant 将 Agent 视为图表的一等公民，与用户等权。它不是附着的对话层，而是与 UI 共用同一套原语操作图表，操作端点由图表核心主动对外暴露。

- **Agent 即用户，用户即 Agent**：Agent 不是图表的外来访客，而是与屏幕前的人同权的操作者。用户在 UI 上能做的一切，Agent 都能通过相同入口完成，反之亦然。等权是架构前提，不是可开关的功能。

- **Agent 服务图表，而非输出文字流**：内嵌 Agent 的意义在于操作用户眼前的图表，而不是用大段文字淹没用户。它的输出落在用户所见界面上——指标、绘图、视口变化——对话只是手段，图表与真实交互始终是主体。

- **AI-Native 原生架构，而非寄生层**：工具以切面方式织入图表 API 原语，而非包成独立一层，因此一份逻辑、状态天然一致、调用零开销。Zed 是原生范本：Agent 构建在编辑器自身地基（GPUI）之上；VS Code 是寄生反例：Copilot 与 Claude Code 经扩展层接入，Claude 扩展本质是外部 CLI 的 GUI 包装。前者让 Agent 原生，后者让 Agent 寄生。

- **Agent 反向推动架构稳定与高效**：引入 Agent 不增加架构负担，反而倒逼架构更好。因为每种能力都必须由统一 API 与统一原语暴露，状态必须内收为 SSOT 并保持绝对一致，状态散落、副本转态、多处写入、并行链路与竞态都无法存续。Agent 与用户走同一条链路，这份约束最终沉淀为更稳定、可测试的图表核心。

- **不盲目使用 MCP**：项目经历三个阶段——早期 JSON 配置式、随后 MCP、最终走向 AI-Native 原生架构。MCP 需要中间层或 DSL，浪费 token、丢失信息，且桥接层自身维护状态副本、侵入前端逻辑。现方案取消桥接：工具直接注册在图表核心上，一次调用即进内核。

- **响应式内核是 Agent 的地基**：StateKernel 是唯一真源——只有 action 能写，computed 自动链式推导，外部只拿 readonly signal，并配合 batch 原子快照与深拷贝冻结。内核零依赖、极致轻量、渲染时机可控，这让 Agent 能以近零开销共享用户的准确状态，也让工具成为 Action 的子集，而非另一套并行系统。


## ✨ 核心特性

- **Agent 原生** - 图表核心通过声明式工具目录暴露领域能力，Agent 与 UI 调用同一套原语。工具只是契约外壳：共享同一状态、同一条执行链路，无桥接层
- **脚本指标** - 用 TypeScript 直接编写指标。QuickJS 沙箱执行并带时间与内存预算，内置带补全与悬浮签名的编辑器，Plot 走既有渲染链路
- **渲染清晰** - 全链路 ResizeObserver 驱动，物理像素对齐，各 DPR 屏幕下 K 线、影线、线条均锐利清晰
- **插件架构** - 渲染器插件化设计，支持动态注册、配置和生命周期管理
- **高性能** - 流畅处理万级数据点，无卡顿缩放平移；**200Hz 屏幕下支持 190-200fps**，单帧生成时间低至 **2ms**
- **多后端渲染** - 统一绘制原语一次提交，支持 **WebGPU**、**WebGL**、**Canvas2D** 三种后端。WebGPU 提供混合 DOM Canvas（无 `compositeTo` 拷贝）、单命令缓冲每帧提交、原生 4x MSAA、基于 ResourceTable 的实例几何缓存。自动降级链路：WebGPU → WebGL → Canvas2D。**200Hz 屏幕下可达 190fps**，每帧 GPU 耗时 **<1ms**
- **交互优化** - 缩放锚点稳定、十字光标精准、拖拽流畅
- **移动端交互优化** - 长按十字线浏览数据不触发滚动，拖拽移动十字线，轻点取消，再次触摸手势滚动
- **商品比较** - 支持无限数量商品走势比较
- **多数据源** - 支持多数据源聚合并可自由扩展
- **批量数据导出** - 选择时间范围后，批量输入多个股票代码，一键导出合并 CSV 文件，支持进度提示
- **自定义 Tooltip** - 通过 `#kline-tooltip` 命名插槽完全自定义 tooltip，引擎提供悬停数据、位置和样式


## ⚡ 性能

本项目把渲染原语直接提交到 Canvas2D、WebGL2 或 WebGPU。设计目标是 **200 FPS（每帧 5 ms）**，下图是实测帧生成时间及其占该预算的比例。

基准条件：1180 × 640 视口、DPR 2、4× MSAA、300–10,000 根可见 K 线，每个场景重复 3 轮合并取百分位。硬件为 NVIDIA GeForce RTX 4060 Laptop GPU，无头 Chrome 155。复现命令见 [`bench/`](bench/README.md)。

![12 条指标线在 Canvas2D、WebGL2、WebGPU 下的帧生成时间与帧预算占用（300 至 10,000 根可见 K 线）](docs/Pics/render-bench-local-promo.png)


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

完整架构文档见 [docs/architecture/architecture.md](docs/architecture/architecture.md)。


## 📜 脚本指标

指标不必提前编译，可以直接用 TypeScript 编写。一份脚本就是一个文件，通过 `defineIndicator` 声明单个指标；引擎只编译一次，随后逐 bar 执行并收集 Plot 点。脚本与数据源、渲染后端无关——宿主提供 K 线，图表适配层负责绘制结果。

```js
defineIndicator({
  version: 2,
  name: 'OC 均价',
  position: Position.sub,
  onBar() {
    plot.Line((open + close) / 2, 'oc-average')
  },
})
```

<details>
<summary>完整示例：成交量潮汐</summary>

```js
defineIndicator({
  version: 2,
  name: '成交量潮汐',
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
<summary>脚本全局变量与绘图参考</summary>

脚本运行前，宿主会注入所需的全部全局变量：

| 全局 | 含义 |
| --- | --- |
| `open` `high` `low` `close` `volume` `time` | 行情序列；`close` 取当前 K 线，`close[1]` 取前一根 |
| `input.int` `input.float` `input.bool` `input.string` | 在 `onBar` 顶层声明参数，变量本身就是用户设置的值 |
| `plot.Line` `plot.LineBR` `plot.StepLine` `plot.StepLineBR` `plot.Columns` `plot.Histogram` `plot.Point` `plot.Shape` `plot.Char` `plot.Arrow` | 输出绘图点，方法名决定图形；每个方法返回可被 `fill` 引用的句柄 |
| `plot.Candle` `plot.Bar` | 接收 OHLC 四个价格，输出蜡烛或美国线；蜡烛支持独立实体、影线、边框色，返回 `void` |
| `fill(from, to, color, title, options?)` | 填充两个 Plot 之间的区域；`from` / `to` 是 `plot.*` 返回的句柄 |
| `ta` | 内置技术分析函数库 |
| `Position` | `Position.main` 主图或 `Position.sub` 副图 |
| `Color` | Material 400 常用色，也可直接写任意 CSS 颜色字符串 |
| `defineIndicator` / `defineLibrary` / `importLibrary` | 声明指标、声明库、使用库 |

`defineIndicator` 还接受可选的 `title` 和 `info`，分别用于指标选择器里的长名称和说明文本；`name` 仍是稳定身份和短名。

`plot.Line` 跨过 `null` 或 `NaN` 空值连接前后有效点，对应 Pine 的 `plot.style_line`；`plot.LineBR` 在空值处断开，对应 `plot.style_linebr`。两者支持相同的颜色、尺寸、虚线和偏移选项，都返回可供 `fill` 引用的句柄。已有脚本若依赖空值断线，应改用 `plot.LineBR`。

`plot.StepLine` 绘制阶梯线，在相邻有效点的水平中点垂直跳变，并跨空值连接；`plot.StepLineBR` 在空值处断开。两者分别对应 Pine 的 `plot.style_stepline` 和 `plot.style_steplinebr`，复用折线选项，返回可供 `fill` 引用的句柄。

趋势计算由 `ta` 提供：`ta.atr(length)` 返回 Wilder ATR；`ta.supertrend(multiplier, atrPeriod)` 返回 `[趋势线, 方向]` 两个序列，方向 `-1` 为上涨、`1` 为下跌，预热期间两者均为 `NaN`。Supertrend 保留旧 core 指标的上涨初始方向，内置 `SuperTrend` 脚本通过两条 `plot.LineBR` 绘制计算结果。

`ta.macd(source, fastLength, slowLength, signalLength)` 返回 `[DIF, DEA, DIF-DEA]` 三个序列，沿用旧 MACD 的首值 EMA 初始化，通用 `ta.ema` 的完整窗口初始化保持不变。内置 `MACD` 默认参数为 12/26/9，柱体翻倍，并按正负、增减绘制四色；从首个有效输入逐根输出，迁移脚本支持 K 线视图。

参数就是普通的 `const` 声明，变量名即参数身份——不需要 `inputs`，也没有 `params` 对象：

```js
onBar() {
  const period = input.int(20, { title: '周期', min: 1 })
  const type = input.string('SMA', { options: ['SMA', 'EMA'] })
  plot.Line(type === 'SMA' ? ta.sma(close, period) : ta.ema(close, period), 'ma')
}
```

内置 `ta` 库提供 `sma`、`ema`、`rma`、`swma`、`alma`、`wma`、`vwma`、`rsi`、`highest`、`lowest`、`highestBars`、`lowestBars`、`stoch`、`cmo`、`linreg`、`crossover`、`crossunder`、`rising`、`falling` 与 `change`。`highestBars` / `lowestBars` 返回负偏移（0 为当前根），并列极值取更早一根，与 Pine 一致。用户库使用同一套 `defineLibrary` 调用，进入同一个全局命名空间。

</details>

- **沙箱执行** — 脚本在内嵌 QuickJS 运行时中执行，每次运行都有时间和内存预算，跑飞的脚本会失败退出而不是拖垮宿主
- **不接触未来数据** — 历史不足时序列返回 `NaN`，脚本永远无法读取未来
- **真实编辑器** — 图表内置基于 CodeMirror 的脚本编辑器，补全、悬浮签名与参数提示均来自编译器所用的同一份声明
- **同一渲染链路** — Plot 走引擎既有的绘图、坐标轴与图例通道，脚本指标与内置指标行为一致

在 `KlineWorkbench` 中打开代码编辑器，即可创建、运行脚本并添加到图表。产品统一管理脚本服务并自动注册内置脚本，无需安装其他脚本包。挂载前设置 `scripts=false` 可禁用脚本并隐藏编辑入口。

完整声明参考见[脚本文档](packages/script/docs/indicator.md)，另有[函数库](packages/script/docs/library.md)与[自动生成的 API 参考](docs/script/api/index.md)。


## 📡 数据源

KLineChart 需要行情数据后端支持。支持的数据源如下：

| 数据源 | 说明 | 文档 |
|---|---|---|
| `gotdx` | 通达信（GOTDX）行情：A 股 / 期货 / MAC，由 `GoTDX-Connector` 提供 | [GoTDX-Connector](docs/data-sources/klinechartquantgo.zh-CN.md) |
| `binance` | Binance 现货 K 线与真实逐笔成交（足迹图 / 订单流），由 `Binance-Connector` 提供 | [Binance-Connector](https://github.com/363045841/Binance-Connector) |
| `baostock` | BaoStock A 股日 / 周 / 月及分钟 K 线，由 `Baostock-Tradingview-Connector` 提供 | [BaoStock](docs/data-sources/baostock.zh-CN.md) |
| `tradingview` | TradingView 全球品种，由 `Baostock-Tradingview-Connector` 提供 | [BaoStock](docs/data-sources/baostock.zh-CN.md) |
| `mt5` | MT5（Exness）本地终端：外汇 / 金属 / 加密 CFD，由 `KCQ-MT5-connector` 提供 | [MT5](docs/data-sources/mt5.zh-CN.md) |
| `ths` | 同花顺（THS）日线：A 股 / 指数 / ETF / 期货 / 期权，需 API Key，由 `KCQ-THS-connector` 提供 | [THS](docs/data-sources/ths.zh-CN.md) |
| `usstock` | 美股：Finnhub 逐笔聚合实时分钟 + Massive 历史分钟与日线，覆盖分钟与日 / 周 / 月线，需 Massive 与 Finnhub API Key，仅常规盘、不复权，由 `KCQ-USStocks-connector` 提供 | [美股](docs/data-sources/usstock.zh-CN.md) |
| `option-data` | Deribit / Binance 期权：原始链、聚合位（翻转位 / 墙位 / 最大痛点 / 净 GEX / 期望波动区间 / 25Δ 偏斜）与历史波动率，由 `KCQ-OptionData` 提供只读 HTTP（`:8095`），用 `-o` 启动，不属于 Connector，不提供 K 线 | [期权数据](docs/data-sources/option-data.zh-CN.md) |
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


## 🖥️ Node 无头宿主

同一套运行时可以在 Node 里不依赖浏览器直接运行：行情、指标定义、计算、警报与脚本。`apps/server` 持有一份 `MarketRuntime`，对外提供只读 HTTP 接口，不创建任何图表或渲染器。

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

`--scripts` 与可选的 `--script-base` 只在启动时读取一次；目录里的每个 `.ts` 都通过同一个 `ScriptService` 编译，并注册到共享定义仓库。脚本名（包括内置脚本）重复会直接中止启动，不会静默覆盖。`--sources` 只启用需要的数据源，对应连接器需要提前运行。

只读接口：`GET /health`、`/rules`、`/triggers`、`/instruments`、`/bars`、`/indicators`，以及用于在共享运行时上计算一次指标序列的 `POST /indicators/series`。

全部启动参数与脚本目录规则见 [apps/server/README.md](apps/server/README.md)，请求与响应结构由 `apps/server/src/http/server.ts` 与 `apps/server/src/http/handlers.ts` 中的类型定义约束。


## 🚀 快速开始

### 1. 安装

产品只有一个包。`vue` 是唯一的 peer 依赖；图表引擎、Agent 运行时、脚本引擎、编辑器页、Web Worker、公开类型、样式与许可证声明都在 tarball 内。

```bash
pnpm add @363045841yyt/klinechart vue
# npm install @363045841yyt/klinechart vue
# yarn add @363045841yyt/klinechart vue
```

不需要安装任何 `@363045841yyt/klinechart-*` 内部包：它们不对外发布。v0.11 处于 alpha 阶段，当前请安装 `alpha` dist-tag（`pnpm add @363045841yyt/klinechart@alpha vue`）或固定具体版本。

在应用入口引入一次产品样式：

```ts
import '@363045841yyt/klinechart/style.css'
```

### 2. 挂载工作台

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

工作台会铺满容器（`width/height: 100%`），宿主元素必须给出明确高度。

- 应用根调用一次 `provideBrowserAppRuntime`，第二个参数决定是否启动脚本服务。工作台的 `scripts` 和 `agent` 参数分别控制编辑器入口与 Agent 面板。
- `chart` 转发图表配置（坐标轴、工具栏、`settings.theme`、`settings.rendererBackend` 等）。
- `initialAgentPanelOpen` 控制 Agent 抽屉是否初始展开。
- 内置脚本指标会在图表挂载前准备；编辑器页与语言服务只在打开编辑器时加载。
- 高级 Agent 接口在同一包的 `@363045841yyt/klinechart/agent` 子入口。

### 3. 提供行情

图表不接受 K 线数组。应用实现 `MarketDataSource`，注册到宿主自己创建的行情实例，再把该实例传给工作台。

<details>
<summary>完整 MarketDataSource 示例</summary>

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

// `api` 与 `toInstrument` 代表你的后端适配层与数据映射（HTTP、WebSocket、文件或数据库皆可）。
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
    // 支撑品种搜索与切换。
    async search(query) {
      const matches = await api.searchSymbols(query.keyword, query.limit, query.signal)
      return matches.map(toInstrument)
    },
    // 按稳定 ID 还原身份与能力。
    async resolve(id, signal) {
      return toInstrument(await api.getSymbol(id, signal))
    },
  },
  bars: {
    // 历史分页：beforeTimestamp 是排他上界，省略表示最新一页。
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
  // 可选实时通道：键就是通道，缺失即不支持。
  streams: {
    // 一次性 bars 通道传输，连接与重连由图表统一管理。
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

实现好数据源后，创建宿主并注册：

```ts
import { createMarketDataHost } from '@363045841yyt/klinechart'

const host = createMarketDataHost()
const unregister = host.registerDataSource(source)
```

在应用根提供注册好的行情宿主，再把选中的品种传给工作台。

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
<summary>数据契约细节</summary>

- `bars.fetch` 返回 `{ bars, olderData }`。K 线为 UTC 毫秒 OHLCV，按时间升序；`beforeTimestamp` 为排他上界，`limit` 为请求页大小。
- `olderData` 只能是 `available`、`exhausted` 或 `unknown`，必须显式声明；不能用空数组表示“没有更多历史”。
- `streams.bars(request, handlers)` 提供一次性 bars 通道传输：`open` / `close` 与 `onOpen` / `onFrame` / `onClose`；连接、重连与存活判断由图表统一管理，数据源不实现重连。
- 帧协议固定为 V1.1：`hello / snapshot / bar / quote / status / ping / error`，统一信封 `{ type, seq, ts }`；增量帧自带 `state: 'forming' | 'closed'`，不再依赖成对到达。
- 实时 K 线能力由 `streams.bars` 是否存在决定，`capabilities` 不再重复声明实时能力。
- `instrument` 与 `period` 是受控属性，修改即切换序列。
- 宿主生命周期归应用所有：`unregister()` 注销单个来源，`host.dispose()` 释放全部资源；卸载工作台不会销毁宿主。
- 本地开发没有后端时，注册内置 mock：`host.registerDataSource(createMockDataSource())`（MOCK）。默认宿主已内置该来源，不要重复注册。

</details>

包含逐笔、分时与交易日历接口的完整契约见[数据源 API](docs/market-data/data-source-api.md)。

### 许可证

完整产品包含 AGPL-3.0-or-later 脚本模块，按 AGPL-3.0-or-later 交付。内部 Apache-2.0 模块保留各自许可证；模块与第三方声明随包发布。


### 4.（可选）启用 AI Agent 控制

`KlineWorkbench` 自带 Agent 面板。图表核心通过声明式工具目录暴露领域能力，Agent 与 UI 调用同一批
原语：同一份状态、同一条执行路径，无 MCP 桥接，无旁路状态副本。高级 Agent API 位于同一个包的
`@363045841yyt/klinechart/agent` 子入口。


## 📖 更多文档

- [渲染链路](docs/rendering/rendering-pipeline.md) - 当前绘制路径：FrameTransaction、Scene/Layer、Renderer 后端
- [脚本指标](packages/script/docs/indicator.md) - 用 TypeScript 声明指标：输入参数、Plot API、函数库


## 📋 组件 Props

`KlineWorkbench` 是对外唯一发布的组件。它自己的 props 只控制功能开关与数据选择；图表配置放在 `chart` 对象里，由工作台转发给图表组件。

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agent` | `boolean` | `true` | 是否显示 Agent 面板；`false` 时不创建浏览器 Agent 宿主 |
| `scripts` | `boolean` | `true` | 是否加载内置脚本指标与警报面板；`false` 时不创建脚本 Worker 池 |
| `initialAgentPanelOpen` | `boolean` | `false` | Agent 面板初始是否展开 |
| `agentContextActive` | `boolean` | `true` | 当前工作台是否为活动图表标签（只有活动标签写入 Agent 上下文） |
| `instrument` | `{ source: string; id: string }` | — | 来源 ID + 稳定品种 ID |
| `period` | `KLinePeriod` | — | 初始 K 线周期 |
| `restoreLayout` | `boolean` | `true` | 挂载时是否恢复布局归档里的活动布局 |
| `layoutStorageId` | `string` | — | 布局归档的稳定身份；多标签各自独立 |
| `chart` | 图表配置（见下） | — | 转发给图表组件的图表选项 |

<details>
<summary><code>chart</code> 配置</summary>

`chart` 接受图表组件的 props，但不含 `runtime`、`scriptsEnabled` 与 `symbols`——这三项由工作台自己提供。常用项：

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `settings` | `Partial<ChartSettings>` | — | 图表设置，如 `theme`（`'light' \| 'dark' \| 'auto'`）与 `rendererBackend`（`'webgl' \| 'webgpu' \| 'canvas'`） |
| `timezone` | `string` | `'Asia/Shanghai'` | 时间显示时区 |
| `yPaddingPx` | `number` | `20` | Y 轴上下留白像素 |
| `minKWidth` | `number` | `1` | K 线最小宽度（逻辑像素） |
| `maxKWidth` | `number` | `200` | K 线最大宽度（逻辑像素） |
| `rightAxisWidth` | `number` | `0` | 右侧价格轴宽度 |
| `leftAxisWidth` | `number` | `0` | 左侧价格轴宽度（`0` = 隐藏） |
| `bottomAxisHeight` | `number` | `24` | 底部时间轴高度 |
| `priceLabelWidth` | `number` | `60` | 价格标签额外宽度（用于显示涨跌幅） |
| `zoomLevels` | `number` | `80` | 缩放级别总数 |
| `initialZoomLevel` | `number` | `3` | 初始缩放级别（1 ~ zoomLevels） |
| `indicators` | `ReadonlyArray<{ definitionId, enabled, params? }>` | — | 受控指标实例列表 |
| `legend` | `LegendOptions` | — | 主图图例配置 |

</details>

<details>
<summary>事件与暴露的方法</summary>

| 事件 | 载荷 | 说明 |
|------|------|------|
| `controller-ready` | `ChartController` | 图表控制器就绪后触发一次 |
| `theme-change` | `'light' \| 'dark'` | 生效主题变化时触发 |
| `error` | `Error` | 组件捕获到错误时触发 |

`KlineWorkbench` 的模板 ref 暴露 `getController(): ChartController | null`。

</details>


## 🗺️ Roadmap

<details>
<summary>已完成与计划项</summary>

- [x] v0.10：图表 AI 原生支持
- [x] K 线缩放锚点稳定，缩放手感提升
- [x] 右轴脱离滚动容器，彻底解决裁剪问题
- [x] 空白区域支持绘制
- [x] 限制垂直平移范围，防止视口脱离数据
- [x] 绘图系统
- [x] 右轴缩放
- [x] 最新价线与右轴标签样式优化
- [x] 面图元工具及渲染
- [x] 更多高级绘图工具
- [x] 支持分钟、多日、月、年 K 线显示
- [ ] 支持将绘制的图形转换为量化代码

</details>


## 📦 发布包

`@363045841yyt/klinechart` 是唯一对外发布的包。引擎、Agent 运行时、脚本引擎、编辑器页面等所有
monorepo 模块都随该包交付，不再单独发布。

| 包名 | 说明 | npm |
|------|------|-----|
| `@363045841yyt/klinechart` | Vue 3 完整产品：`KlineWorkbench`、`useChart` 与图表引擎 | [npm](https://www.npmjs.com/package/@363045841yyt/klinechart) |


## 🚀 What's New

<details>
<summary>版本更新摘要</summary>

- **v0.11**
  - **Agent 运行时** - 随包交付的 Agent 运行时，支持 OpenAI 协议，Agent 通过与 UI 相同的 `@tool` 原语驱动图表；新增 @tool 注册基础设施、绘图 Agent 工具，以及 Web/Electron 共享的 Agent 工作区
  - **脚本指标引擎** - 一个指标就是一个纯 TypeScript 文件，在带时间与内存配额的 QuickJS 沙箱中运行；内置 CodeMirror 编辑器、`ta` 技术分析库与用户自定义库；绘图走同一条渲染链路，脚本指标与内置指标行为一致
  - **绘图工具** - 支持子图与分时绘制、workspace 隔离、多选批量编辑、空白区域锚点、单行内联文本编辑、框选成组拖拽与标签位置配置
  - **分时与工作区** - 五日分时、分时指标原生支持与持久化视图工作区
  - **渲染** - WebGL 可见画布直绘
- **v0.10** 以统一 MarketDataProvider 重构数据层，新增多日分时、图表与 Agent 共享的统一指标查询管线、Fibonacci/矩形/箭头标注工具，并将对比模式升格为独立图表模式。Vue/React/Angular 绑定对齐统一 Provider 契约，同时修复多项渲染与状态一致性问题。
- **v0.9.0** 自研 Core 层响应式模型迁移，时序问题消除
- **v0.9.0** 单路径 Scene 渲染器 + WebGPU 后端（混合 DOM Canvas，无 compositeTo）、FrameTransaction 响应式、设备丢失恢复、自动降级 WebGPU → WebGL → Canvas2D
- **v0.8** 支持商品比较，支持多数据源聚合
- **v0.7** 渲染器注册链路AOP重构，支持装饰器语法，拆分monorepo，支持vue、react（实验性），core单独发包，令牌化颜色系统
- **v0.6.10** 统一 WebGL 渲染上下文共享，重构副图生命周期管理 — 通过 SubPaneManager 集中管理副图实例，paneId 作为一等标识
- **v0.6.6** 综合渲染优化：价格转坐标批量化、刻度位置与几何数据缓存、月份键值计算优化；**200Hz 屏幕下稳定 190-200fps**，单帧生成时间降至 **2ms**
- **v0.6.3** K 线、成交量柱、MACD 柱支持 WebGL 渲染，大幅提升整体性能
- **v0.6.1** 双层 Canvas 架构：Main + Overlay 分层渲染，引入 UpdateLevel 选择性更新，**200Hz 显示器下稳定 180fps 低抖动**
- **v0.6.0** 重构指标计算管线：MA/BOLL/EXPMA/ENE/RSI/CCI/STOCH/MOM/WMSR/KST/FASTK 统一采用 Calculator → Scheduler → StateStore → Renderer 无状态架构，提升性能与可维护性
- **v0.5.6** 对数价格轴支持，网格线在像素层面均匀分布
- **v0.5.2** 新增高级绘图工具：平行通道、回归趋势、平滑顶底、不相交通道
- **v0.5.0** 完整绘图工具系统，支持直线、矩形、文字绘制与样式编辑
- **v0.4** 现代化 UI，左侧工具栏、右轴优化、TradingView 式缩放手感

</details>


## 产品许可证

完整 Vue 工作台按 [AGPL-3.0-or-later](packages/vue/LICENSE) 交付。内部 Apache-2.0 模块保留各自许可证；产品包含模块与第三方许可证声明。

