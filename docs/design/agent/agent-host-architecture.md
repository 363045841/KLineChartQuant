# Agent 宿主架构：一个 origin 一个运行时

本文规定浏览器 / Node 宿主与页面的职责边界、协议与 Provider 设置契约；会话持久化细节见 [Pi 持久化会话](pi-durable-sessions.md)，工具目录见 [Agent 工具目录](agent-tool-catalog.md)。

## 所有权

Agent 运行时的所有者是宿主，不是单个图表组件：

- 浏览器多标签场景由 origin 级 SharedWorker 持有唯一宿主；没有 SharedWorker 的单页面宿主（移动端 WebView）回退为页面唯一 DedicatedWorker。两者共用同一套 `AgentHost` 实现与消息协议，不需要额外互斥锁。
- 每个 document 一个 `AgentClient`（文档级单例），多个图表标签共用同一份连接；SharedWorker 每条 `connect` 端口登记一个 `clientId`。
- 业务模型全部复用 Pi 与既有契约：协议只新增信封（方法名、请求 id、协议版本、事件与页面能力路由），不重新描述会话、运行或工具。

```text
页面（可多个窗口、每个窗口多个图表标签）
  AgentClient（每个 document 一个）
        ↕ MessagePort / Worker 消息通道（请求 / 应答 / 事件 / 提问 / 工具执行）
SharedWorker 或 DedicatedWorker（每个 origin / 页面一个）
  AgentHost
    ├── AgentApplicationService（运行编排、用户内容校验与图片入库前适配、已打开会话）
    ├── AgentSessionService（pi-durable 会话与文档）
    ├── AgentSettingsStore（Provider 配置、模型目录与输入模态、选择偏好、工具禁用集合、凭据、搜索来源）
    └── 页面能力路由（工具执行、提问卡片、客户端租约）
```

## 职责划分

| 能力 | 位置 | 理由 |
| --- | --- | --- |
| 会话、运行、事件、观察租约 | 宿主 | 单写者资源，跨页面共享 |
| Provider 配置、模型集合、凭据、工具启用、搜索来源 | 宿主持久化（浏览器 IndexedDB / Node 文件） | 只能有一个事实来源；worker 内没有 localStorage |
| 图表上下文、图表工具执行 | 页面 | 依赖 Core 的 `ChartAgentController` |
| 提问卡片渲染与作答 | 页面 | 属于界面；宿主只等待一次应答 |
| 图片处理器注入 | 宿主启动 | 两个宿主都必须由入口注入 Pi WASM 图片处理器：浏览器 Worker 按同源 URL 加载，Node / Electron 主进程按构建资产路径读取并编译；适配逻辑与模型限制共用同一份 Pi `fitImages` |

运行请求携带发起页的 `clientId` 与图表工具描述（名称、说明、参数 Schema、副作用）。宿主组装计划时只使用这份描述；模型调用图表工具时经 `tools.execute` 回到发起页执行，参数与结果原样过线。工具不可用（页面解绑、未声明）返回 `TARGET_LOST` / `TOOL_NOT_ALLOWED`，plan 模式写入由宿主 `withModeGate` 返回 `PLAN_MODE_READ_ONLY`，不把请求发给页面。

## Provider 设置：文档是唯一事实

- **一个写者。** 设置文档只通过 `AgentSettingsStore.update(draft => …)` 提交一次完整变更；调用方拿到的是隔离副本，读到的永远是投影（快照或运行时设置），拿不到可变文档。
- **一个读口径。** 页面只消费 `ProviderSnapshot`（revision、全部 Provider 的连接/连接版本/停用标记/全部模型/停用偏好/凭据存在性、派生后的有效选中模型与思考强度、有效标题总结模型），不再分别拉 status / profiles / models / catalog。
- **命令只传标识。** 写命令接收 `providerId` 与 `modelId`；模型元数据由宿主在目录同步时校验并固化，页面不传视图对象。
- **偏好与派生分离（SSOT）。** 设置文档只保存源事实与用户偏好：Provider 启停标记、连接与凭据、模型目录与停用偏好、模型选择偏好、标题模型偏好、搜索来源偏好与工具禁用集合。有效模型、有效标题模型、有效思考强度、模型输入模态与可用性全部由 `contracts/provider.ts` 的共享派生函数计算，宿主投影、运行计划、标题生成、输入框、会话设置与 Provider 设置页共用同一份规则。命令只写自己负责的源事实：停用 Provider/模型、删除 Provider、清空搜索 Key 或刷新目录都不会清空或改写其他选择偏好，也不会因派生目标不可用而拒绝；只有用户主动提交新选择时才校验该新输入是否可用。陈旧偏好由派生层自然忽略，重新启用或目录恢复后自动重新生效。
- **Provider 启停。** `setProviderEnabled` 只写 Provider 的 `disabled` 标记；停用后 Provider 从概览主网格移到底部「已停用的提供商」列表，其模型不进入任何可选池、不参与自动目录刷新，但连接、凭据、模型和模型停用偏好全部保留；启用后原偏好自动恢复。详情页提供「停用」按钮，停用后回到概览，删除仍是独立的破坏性操作。
- **目录刷新即同步模型。** `refreshModels` 每次向 `/models` 现取不缓存，并用远端返回的模型集合整体替换 `Provider.models`；远端不再提供的模型从目录移除，`disabledModelIds`、`modelPreference`、`titleModelPreference` 等偏好保持不变，由派生层判断当前是否可用。目录声明的输入模态写入 `catalogInputModalities`，用户手动声明写入 `inputModalityOverride`，有效模态由共享派生函数按「目录声明优先、其次用户声明、否则仅文本」计算；目录刷新只更新目录声明，不回填旧有效值，目录已声明时拒绝用户覆盖。
- **连接变化不清空模型。** 换地址或凭据只递增 `connectionRevision`，不清空当前模型；下一次目录刷新按新目录整体替换。
- **运行时设置是投影。** 运行计划从同一份设置快照原子投影出有效模型设置与 API Key；`OpenAiCompatibleProviderSettings` 由「连接 + 有效选中模型 + 派生思考强度 + 派生输入模态」现算，选中模型不可用或 Provider 无连接时视为未配置，不需要散落的清理逻辑。标题模型固定偏好不可用时有效值回退为跟随运行模型，不修改存储偏好。
- **设置文档版本。** 解析器接受当前版本 11，并支持 `v1/v2 → v3 → v8 → v9 → v10 → v11` 与 `v7 → v8 → v9 → v10 → v11` 两条迁移链：v1/v2 把旧模型池按配置名称分发为 profile；v3 把 profiles 展平为全部同时可用的 providers，把活动配置的 `selectedModelId` / `reasoningEffort` 合成为全局模型选择偏好，旧 `exaApiKey` 转为 Exa 搜索凭据并把搜索来源固定为 Exa；v7 把旧 `enabledModels` 映射为 `models` 并初始化空黑名单；v8 → v9 显式补齐标题模型偏好；v9 → v10 仅提升版本；v10 → v11 为每个 Provider 补齐 `disabled: false`，把旧 `inputModalities` 中带图片的能力迁移为 `inputModalityOverride`，并将 `selectedModel` / `titleModel` 重命名为 `modelPreference` / `titleModelPreference`。v4–v6 与其它未发布版本或非法文档显式报 `INVALID_PAYLOAD`，不保留 LocalStorage 导入入口。

## 关键行为

- **上下文随运行冻结。** 页面在 `startRun` 等调用前提交当前图表上下文；宿主在 `createPlan` 时把上下文与参考时间组成 `turnContext` 写入运行计划，运行期间图表变化不影响已提交的计划。
- **用户内容与图片边界。** 用户输入是有序内容 part（文本与图片），页面输入框、历史编辑、重试与模型请求共用同一份内容；图片在宿主写入会话前用 Pi `fitImages` 按目标模型限制缩放、转码并校验，坏图不再被静默丢弃而是以 `INVALID_PAYLOAD` 显式失败，模型不支持图片时同样显式失败，超过数量上限为 `PAYLOAD_TOO_LARGE`。模型能力由模型列表行右侧的「模型能力」胶囊按钮进入独立设置页修改；目录已声明时该页只展示由目录声明的能力。
- **会话订阅归观察租约。** 页面 `openSession` 从宿主取得一份租约，切换会话或面板卸载时释放；同一会话的最后一个租约释放后宿主才关闭订阅。会话被删除时其全部租约一并丢弃；页面断开时宿主释放该页全部租约。
- **提问只有一次结算。** 宿主持有等待中的 `questions.ask` 请求；页面作答或取消时回应同一请求。运行中止或页面调用失败时宿主发送 `question.dismiss`，页面撤销卡片并把该提问结算为取消。
- **发起页消失即失败。** 页面在 `pagehide` 主动 `detach`；宿主让该页所有未完成调用以 `TARGET_LOST` 失败、释放该页租约并移除其工具声明，不静默挂起。失败经工具失败边界回到模型或结束等待中的回答，不会留下永久 pending。
- **工具状态只存禁用集合。** `disabledTools` 为空表示全部开启；新增工具默认开启，用户关闭后加入集合。页面图表工具与宿主工具（网络搜索、`ask_user`）合并为可配置清单。
- **会话文档。** `KqSessionDoc` 保存标题状态与最近活动时间，目录由扫描官方会话记录并按文档快照生成；旧版主分支会话在打开存储时一次性回填，见 [Pi 持久化会话](pi-durable-sessions.md)。

## 包边界

| 入口 | 内容 | 使用者 |
| --- | --- | --- |
| `@363045841yyt/klinechart-agent-runtime` | 框架无关契约、应用服务与共享实现 | 宿主 / 工具层 |
| `@363045841yyt/klinechart-agent-runtime/browser` | 宿主客户端、协议、错误 | 页面 |
| `@363045841yyt/klinechart-agent-runtime/browser-host` | 宿主、设置存储、会话存储 | SharedWorker / DedicatedWorker |
| `@363045841yyt/klinechart-agent-runtime/node` / `node-host` | Node SQLite 会话与 Node 宿主装配 | Node / 桌面宿主 |

页面入口不导出任何宿主实现；根入口源码不含 Node、SQLite 或 Electron import（`package-boundary.test.ts`）。

## 失败语义

- 传输层不可恢复或 worker 启动失败 → 客户端让所有待办以对应错误失败（transport 不可用为 `ABORTED`，worker 启动失败为 `INTERNAL_ERROR`，消息非法为 `INVALID_PROTOCOL`），页面进入不可用态并可重试，不留下永久等待。
- 协议版本不匹配 → 请求以 `INVALID_PROTOCOL` 拒绝，不猜测兼容。
- 跨线程载荷不可克隆 → 客户端在发出前以 `INVALID_PAYLOAD` 失败，不把传输错误归因给 Provider。
- 页面声明的工具在执行时已不可用（页面断开、图表解绑、工具未声明）→ `TARGET_LOST` / `TOOL_NOT_ALLOWED`。
- 设置文档形状非法或版本不支持 → `INVALID_PAYLOAD`，不尝试修复或重置。
