# 同屏多图分屏网格与跨实例选择性同步协议

单标签页内的同屏多图分屏（Multi-Chart Grid）由框架无关的 `MultiChartGridController`（`components/multiChartGrid`）统一协调宫格拓扑、焦点窗格、单格最大化与跨图联动总线。

## 1. 宫格拓扑与焦点所有权

- 拓扑只描述一份 `TopologyGrid`（`columns / rows / primaryRowSpan`），窗格数由 `columns * rows - (primaryRowSpan - 1)` 派生；图标与真实网格共用这份描述，不另写 SVG 或 CSS 分支。
- 标准拓扑覆盖 `1x1`、`1x2`、`2x1`、`1+2`、`2x2`、`2x3` 与 `2x4`。
- `cell-0` 固定为工作台主图窗格；缩减宫格只卸载超界副窗格（`cell-1..cell-7`），主图实例与已加载历史缓存保持不变；越界焦点与最大化请求直接忽略。
- 任意多图状态下触发 `toggleMaximize`（默认 `Alt+Enter`）仅隐藏其余窗格而不销毁实例。

## 2. 跨窗格选择性同步总线（`ChartSyncFlags`）

- **`symbol`（品种联动）**：开启时顶栏品种切换只写主图并广播到全部副窗格；关闭时只作用于当前激活副窗格。焦点副窗格尚未挂载时显式 no-op，不回落到主图。
- **`interval`（周期联动）**：开启时任一窗格切换周期都写主图，再由主品种 spec 传播到全部副窗格；关闭时各窗格独立。顶栏周期在联动开启时同样以主图为唯一写目标。
- **`crosshair`（时间戳十字线同步）**：不同周期窗格的逻辑索引不等距，广播携带绝对毫秒时间戳与源窗格身份。消费窗格用已提交的 `frameGeometry` 把时间戳映射为可见逻辑索引，再调用引擎的 `lockCrosshairAt` 绘制锁定竖线；宿主不再自绘 DOM 线，也不写响应式状态到绘制阶段。
- **`timeRange`（可视时间范围联动）**：主图从 `frameGeometry` 的可见槽位取首尾时间戳，副窗格接收时间戳后调用 `frameTimeRange`；联动只在副窗格未获得焦点时生效。

## 3. 共享运行时与渲染资源预算

全部窗格共享同一个宿主 `MarketRuntime` 与数据源连接池，相同品种与周期自动复用底层行情序列与实时流订阅。副窗格渲染后端默认 `canvas`，可通过 `KLineChart` 的 `secondaryRendererBackend` 覆盖，用来控制 4 / 6 / 8 宫格的 WebGL 上下文预算；副窗格关闭布局自动保存，不产生隐藏归档。

## 4. 持久化

宫格拓扑与四项联动开关属于工作区级状态，通过统一的 LocalStorage 持久化原语保存（键按 `layoutStorageId` 隔离），不进入核心布局归档；快照解码只接受已知拓扑与布尔开关，损坏数据回退到默认值。
