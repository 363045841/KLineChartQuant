# 运行时所有权与宿主边界

本文规定行情宿主、共享运行时、图表、警报与宿主服务之间的生命周期归属；数据格式与存储细节见 [浏览器持久化与迁移](../persistence/persistence.md)，计算与警报内部契约见 [行情计算与脚本警报](calculation-hub-and-alerts.md)。

## 应用组合根

- 浏览器应用根由 `provideBrowserAppRuntime(context, scriptsEnabled, onError, options?)` 装配：调用方提供并负责释放 `MarketDataContext`；函数内部创建实例级 `DefinitionRegistry`、一个 `createMarketRuntime({ market: context, definitions, clock })`、警报存储与服务（`openBrowserAlertStore` + `createAlertRuntime`，可带宿主错误的唯一出口），并在 `scriptsEnabled` 时创建脚本服务（Web Worker 池 + 同一 IndexedDB 用户脚本持久化）。返回的警报服务引用与注入上下文都由应用根持有，工作台只读注入，不创建或释放共享服务。
- Node 进程使用相同运行时工厂 `createMarketRuntime`，脚本服务由宿主注入 Node Worker 池与持久化端口；不需要图表也可单独运行警报。
- 同一个浏览器应用根内多个工作台共享同一套定义注册表、行情宿主、计算中枢与警报/脚本服务；图表左侧的 `LayoutManager` ID 只标识图表布局归档，不是行情或警报的业务身份。警报规则按数据源、品种、周期和复权寻址，服务生命周期随宿主而不是图表。
- 应用根销毁时等待进行中的警报/脚本初始化，按顺序释放已创建服务、共享运行时与定义注册表；警报存储初始化失败时先释放已打开的警报存储并交给 `onError`。

## 图表与宿主边界

- `createChartController` 只消费传入的 `runtime`：创建 `ChartStateKernel`、Scene、各领域命令面与布局管理器；它不创建、也不销毁 `MarketRuntime`、`MarketDataContext`、定义注册表或警报服务。图表销毁释放自身 Layer、订阅、布局管理器与渲染后端连接，但不释放共享运行时。
- 图表通过自己的计算 client 设置指标计算计划并持有展示投影；行情订阅由图表自己的 `ChartDataManager`/`BarsSeries` 租约持有，随序列切换或销毁释放对应租约。图表只从 `runtime.definitions` 读取已注册定义，定义实现的变化通过注册表提交信号驱动重算与投影。
- 警报服务持有自己的计算 client，只为当前启用且有定义/未过期规则的行情保留 `runtime.data.bars(...)` 订阅租约；计划变化时释放不再需要的租约。图表与警报任何一方关闭都只清自己的 client 与租约。
- K 线修订由 `MarketDataService` 在写入时发布；`createMarketRuntime` 的 feed pump 是唯一向计算中枢发布修订的入口，修订携带序列选择、数据变更、实时帧时间/收盘标记，并受合并窗口与背压节奏限制。要求逐次结果的消费者（`onResult`）保留中间修订，其余计算合并等待最新版；预览读取进入同一计算队列。

## 脚本工作区两端

- 图表编辑器与警报共用同一个脚本工作区与实例级定义注册表：`packages/script-chart` 的 `ScriptService` 与 `scriptWorkspaceCodec` 定义 `ScriptWorkspace { scripts, folders }`，持久化在独立用户脚本库的 `documents` 键；共享运行时只持有注册表，脚本服务启动后把用户脚本与内置脚本注册到该注册表。
- 图表从定义的 Plot 声明生成渲染绑定（指标计算器与渲染层由定义注册表元数据派生）；警报只消费定义注册表的 descriptor/definition，不直接读取源码或扩展表。
- 警报把规则与触发记录分别写入警报库的 `rules` 与 `triggers` store；触发追加事务成功后才发布触发记录并通知订阅者，规则持久化与触发清空走串行写入队列，失败统一交给 `onError`。警报服务启动时从规则行与触发记录快照重建状态。

## Web 与桌面宿主

- Web 页面与 Electron 渲染进程各自是一个浏览器宿主；同一页面内的工作台共享该页面的服务。Electron 每个窗口各自运行独立渲染进程，目前没有跨窗口运行时（行情宿主、计算中枢、警报服务）协调：窗口间只通过主进程窗口清单和渲染进程的标签库共享工作区身份与标签移交信息，不复制图表状态。
- Electron 主进程负责单实例锁、随包分发的本地行情后端托管、Agent 主机和窗口生命周期；后端与 Agent 主机按进程创建一次并通过 IPC 被所有窗口共享，但窗口的 `MarketRuntime` 仍由各渲染进程自己的应用根创建。
- 桌面窗口的会话清单、标签提交、跨窗口接管、拖放输入边界和持久化范围见 [浏览器持久化与迁移](../persistence/persistence.md)。
