# 浏览器持久化与迁移

本文是浏览器持久化、数据库定义、归档迁移、命名空间与工作区恢复的单一事实来源；不覆盖行情缓存的内存策略、服务端存储和登录权限。布局文档当前字段与归档生命周期见 [布局文档](../state/layout-document.md)，标签页与桌面窗口的外部行为见本文“工作区与桌面”一节。

## 1. 持久化框架

入口在 `packages/core/src/foundation/persistence/`；公开出口是包级子路径 `@363045841yyt/klinechart-core/persistence` 与 `./persistence-scope`。

### 1.1 文档仓库契约

| 契约 | 语义 |
|------|------|
| `PersistenceCodec<T>` | `decode(value): T \| null` 与 `encode(value): unknown`；结构不识别返回 `null`，由仓库转成损坏错误 |
| `DocumentKey` | `string \| number \| readonly string[]`；数组键用于同一 object store 内按维度分区 |
| `DocumentDriver` | `transaction(storeNames, mode, run)` 与 `dispose()`；连接和生命周期由创建者持有 |
| `DocumentTransaction` | `get` / `put` / `delete` / `entries(limit?)`；同一事务内读写有序，`entries` 按主键升序 |
| `DocumentStore<T>` | `read` / `write` / `update` / `remove` / `dispose`；所有失败都以异常表达 |

共同语义（`documentStore.ts`、`types.ts`）：

- `read()` 返回 `null` 只表示记录确实不存在；记录存在但 `decode` 返回 `null` 抛 `PERSISTENCE_CORRUPT`，读取或事务失败抛 `PERSISTENCE_READ_FAILED`。
- `write()` 只写整份文档；编码在事务前完成，`codec.encode` 抛错属于调用方契约错误，不兜底、不转成存储错误。
- `update(change)` 在同一 `readwrite` 事务中读取最新值、解码、调用 `change(current \| null)`、编码并写回；已有记录解不开时直接失败，不把损坏记录当空值交给 `change` 覆盖。
- 一次写入失败会中止事务并回滚本次事务的所有写入；已提交状态保持不变。
- `createDocumentStore(options)` 使用调用方传入的驱动，`store.dispose()` 只让该仓库拒绝后续操作，不关闭驱动；`createIndexedDbDocumentStore(options)` 是自包含装配，`dispose()` 同时释放仓库与驱动。
- `createMemoryDocumentStore(initial?)` 与 IndexedDB 仓库同契约，读写使用 `structuredClone` 隔离调用方对象；释放后所有操作抛 `PERSISTENCE_CLOSED`。

### 1.2 IndexedDB 驱动与数据库定义

`createIndexedDbDriver(options)` 是唯一接触 Open/Upgrade/Transaction API 的实现：

- 连接按需建立、同一驱动实例复用；打开中并发调用共享同一个 Promise。`databaseName` 在打开时经 `scopedPersistenceName` 处理。
- `connection.onversionchange` 主动关闭并丢弃连接，下一次操作重新打开；旧页面随后用较旧版本打开会收到 `VersionError`，映射为 `PERSISTENCE_VERSION_MISMATCH`。
- 无 `indexedDB` 或普通打开失败映射为 `PERSISTENCE_UNAVAILABLE`；`onblocked` 映射为 `PERSISTENCE_BLOCKED`；事务在 `readwrite` 下失败映射为 `PERSISTENCE_WRITE_FAILED`，`readonly` 下为 `PERSISTENCE_READ_FAILED`；`dispose()` 后为 `PERSISTENCE_CLOSED`。
- `DocumentTransaction.put` 省略键时由 store 的 `keyPath` 或 `autoIncrement` 生成键；`entries` 到达 `limit` 后停止 `continue`，事务自然提交。

数据库结构由 `DatabaseDefinition`（`migration/types.ts`）声明：`name`、`stores`（`name` / `keyPath?` / `autoIncrement?`）与按版本升序排列的 `steps`（`MigrationStep { version, execute(database, transaction) }`）。

- `databaseVersion(database)` 取最后一个步骤的版本，没有步骤时为 `0`；`createDatabaseDriver(database)` 把库定义装配成 `DocumentDriver`。
- `upgradeTo(database)` 在 IndexedDB `versionchange` 事务内依次执行 `version > oldVersion` 的步骤；迁移步骤只能追加、版本必须递增，不删除或重写已发布步骤。
- `ensureStore(connection, store)` 幂等建 store，已存在时不改动；适合重复打开或已存在旧 store 的场景。
- `migrateStore(transaction, storeName, migrate)` 用游标遍历 store 全部记录，逐条调用 `migrate(value, key)`；返回原对象表示不变且不写回，返回新对象才 `cursor.update`。同一归档的多步数据转换必须按顺序衔接，后一步接收前一步结果；目录升级步内不做网络请求或异步工作。

### 1.3 LocalStorage 持久化原语

`createLocalStoragePersistence(options)` 绑定一个 JSON key，`options` 包含 `key`、`codec`、可选 `storage`、`debounceMs`（默认 `1000`）、`flushOnPageHide`（默认 `true`）与 `onBackgroundError`。

- `load()`：无记录或无可用 storage 返回 `null`；读取异常抛 `PERSISTENCE_READ_FAILED`，JSON 解析失败或 codec 返回 `null` 抛 `PERSISTENCE_CORRUPT`。
- `save(value)` 立即写入并取消待写快照；写入失败抛 `PERSISTENCE_WRITE_FAILED`，无 storage 返回 `false`。
- `schedule(createValue)` 只记录延迟回调，到点或 `pagehide` 时才调用 `createValue()` 并写入；`flush()` 立即提交最新待写快照；`clear()` 删除 key 并取消待写快照；`dispose()` 移除 `pagehide` 监听并补写最新快照。
- 后台补写失败交给 `onBackgroundError`，缺省 `console.error`；`bindSnapshotPersistence(persistence, getSnapshot)` 把带 getter 的实例收敛为无参 `schedule` / `dispose` 宿主契约。
- `getBrowserLocalStorage()` 访问被浏览器拒绝时抛 `PERSISTENCE_UNAVAILABLE`。

## 2. 版本语义

版本号分三层，彼此不能混用：

| 层 | 载体 | 当前值/规则 | 何时生效 | 失败语义 |
|----|------|-------------|----------|----------|
| IndexedDB 结构版本 | `DatabaseDefinition.steps` 的最高 `version` | 每个库独立；只增不减 | `indexedDB.open` 的 `versionchange` 事务 | 迁移抛错或事务 abort，整个结构升级回滚；旧页面收到版本错误 |
| 文档/归档格式版本 | 记录内的 `version` / `schemaVersion` | 布局文档 `CHART_DOCUMENT_VERSION = 2`；指标模板归档 `schemaVersion = 2`，单条模板 `INDICATOR_TEMPLATE_VERSION = 1`；旧布局文档 `version` 6/7/8 或 v1 文档 `version = 1` | 每次 decode 与写入前校验；运行时只消费当前格式 | 当前 codec 识别失败抛 `PERSISTENCE_CORRUPT`，原记录不覆盖 |
| 遗留存储迁移链 | 独立旧数据库或旧记录形状 | v1/v6/v7/v8 布局 → v2；旧图元 v6/v7 → v8；旧绘图模板 → v2；旧警报 v2/v3；无版本指标归档 → schema 2 | 库升级步骤内或布局首次加载时一次性执行 | 任一迁移失败时不写 marker / 不写默认文档，保留旧记录可重试 |

当前布局存储用新库名把格式版本与库隔离：当前库 `@363045841yyt/klinechart-chart-documents-v2` 的 IndexedDB 结构版本是 `1`，文档格式版本是 `2`；旧库只作为第一次加载的只读迁移来源。其余数据库的格式迁移优先写在数据库升级步骤中（指标模板、绘图模板、警报），不改运行时读取路径。

## 3. 数据库与本地存储注册表

### 3.1 IndexedDB

| 所有者 | 数据库名 | object store | 结构版本/步骤 | 键与格式 |
|--------|----------|--------------|---------------|----------|
| Core 布局 | `@363045841yyt/klinechart-chart-documents-v2` | `layouts` | v1：`ensureStore` | 键 `documents` 或 `['documents', storageId]`；值为 `LayoutArchive`；另存迁移标记键 `legacy-layout-migration` / `['legacy-layout-migration', storageId]` |
| Core 指标模板 | `@363045841yyt/klinechart-indicator-templates` | `templates` | v1：建 store；v2：把无版本归档补 `schemaVersion: 2` | 键 `archive`；值为 `IndicatorTemplateArchive`（归档 schema 2，单模板 version 1） |
| Core 绘图模板 | `@363045841yyt/klinechart-drawing-templates` | `templates` | v1：建 store；v2：`migrateStore` 把旧样式子集迁为 `settings` | 键为图元类型 `DrawingKind`；值为 `DrawingTemplate[]` |
| Core 警报 | `@363045841yyt/klinechart-alerts` | `rules`（`keyPath: 'id'`）、`triggers`（自增） | v2：删除未发布的单 store `alerts` 并建两个 store；v3：迁移规则/触发记录的旧周期与品种能力写法 | 规则按 id 一行；触发记录自增主键；无文档版本字段 |
| Vue 工作区标签 | `@363045841yyt/klinechart-desktop` | `workspaces` | v2：`ensureStore`（兼容已有 v1 store） | 键 `workspace:<workspaceId>`；值为 `WorkspaceTabs { tabs, activeTabId }`，`readWorkspaceTabs` 严格校验 |
| Vue 自选股 | `@363045841yyt/klinechart` | `watchlist` | v1：`ensureStore` | 键 `items`（`SearchableSymbol[]`，解码过滤畸形项）；键 `grouping`（`instrumentType` 或 `source`） |
| Script 用户脚本 | `@363045841yyt/klinechart-user-scripts-v2` | `scripts` | v1：`ensureStore` | 键 `documents`；`decodeScriptWorkspace` 对缺失字段/类型错误抛出格式错误，不返回部分结果 |

旧布局迁移来源（只读、只打开已存在的库，记录原样保留）：

| 数据库名 | store | 键 | 可识别文档 |
|----------|-------|----|------------|
| `@363045841yyt/klinechart-chart-documents` | `layouts` | `documents` 或 `['documents', storageId]` | `version === 1` 的 v1 文档 |
| `@363045841yyt/klinechart-layouts` | `layouts` | 同上 | `version` 为整数 6、7、8 的旧布局文档 |

Agent 运行时（`packages/agent-runtime`）不在 Core 持久化框架内：浏览器宿主默认使用 `kq-agent-settings`（设置文档）与 `kq-agent-durable-v2`（会话），并接受 `settingsDatabaseName` / `sessionDatabaseName` 覆盖；需要按租户隔离的宿主必须在启动时传入经 `scopedPersistenceName` 派生的名称，不能依赖默认库名。

### 3.2 LocalStorage / sessionStorage

| 所有者 | 键 | 值/语义 |
|--------|----|---------|
| Vue 行情宿主 | `klinechart.market-data` | `MarketDataConfiguration`（连接地址与非敏感策略）；损坏值按无配置处理并记录日志 |
| Vue 行情宿主 | `klinechart.aggregation-sources` | 旧版按 Provider 保存的配置，只在当前配置缺失时一次性迁移并写回当前配置；不删除旧键 |
| Vue 侧边栏 | `workbench.sidePanel.width`、`workbench.sidePanel.side` | 有限数值宽度；`left` / `right`；读取失败经 `loadPreference` 回退缺省 |
| Vue 工具栏收藏 | `chart.kLineLevelFavorites`、`chart.kLineAdjustmentFavorites` | 选项数组，解码按各自合法值域过滤去重 |
| Vue 多图分屏 | `@363045841yyt/klinechart/multi-grid/v1:<layoutStorageId 或 default>` | `MultiChartGridSnapshot`（拓扑 + 联动开关）；读取失败按无配置，保存失败降级为会话内存态 |
| Vue Agent 工作区 | `agent.workspace-preferences` | `AgentWorkspacePreferences { locale, mode, collapseReasoning }`；非法值拒绝，缺省按浏览器语言生成 |
| Vue 工作区外观 | `@363045841yyt/klinechart/appearance` | `ThemeMode`；经 `scopedPersistenceName` 生成实际 key；只接受声明模式，否则默认；写前同步当前窗口并监听 `storage` 同步其他窗口 |
| Vue 品牌图标缓存 | sessionStorage `@363045841yyt/klinechart/symbol-logos/v1` | 图标目录最近使用缓存；隐私模式下退化为内存 |

所有经过 Core 原语的键/库名都在创建时应用持久化范围；上述直接读 `localStorage` 的工作区外观在 `provideWorkspaceAppearance` 中显式调用 `scopedPersistenceName`。颜色预设不使用独立 LocalStorage 键，随布局文档的 `settings.colorPresetSettings` 保存。

## 4. 浏览器持久化范围

- 在动态导入 Vue/React 图表或创建任何存储之前，从 `@363045841yyt/klinechart-core/persistence-scope` 调用 `configureBrowserPersistenceScope(scope)`。该子路径不导入图表也不创建存储。
- `scope` 去掉空白的空串抛错；第一次真正创建存储（调用 `scopedPersistenceName`）后生效范围被声明，之后再调用不同范围直接抛错，要求刷新页面。页面退出、切换账户/工作区必须销毁页面并重新加载，模块级缓存与旧异步回调不得跨范围复用。
- 配置非空范围时，`scopedPersistenceName(name)` 返回 `kcq:<encodeURIComponent(scope)>:<name>`；未配置时原样返回 `name`。IndexedDB 驱动用其作为数据库名，LocalStorage 原语用其作为键；模板跨标签广播频道名也使用 `scopedPersistenceName(databaseName) + ':archive-changes'`。
- 未配置范围的库预览保持原存储名称；产品或 SaaS 宿主不自动读取、复制或迁移旧共享数据。
- 命名空间是浏览器数据分区，不是权限边界：同源脚本仍可访问其他分区，云端数据操作必须独立验证登录会话与组织成员关系。

## 5. 布局文档与归档

### 5.1 布局设置唯一持久化来源

图表的全部内置设置和配色预设随布局文档的 `settings` 保存、复制和切换，包括渲染后端（`rendererBackend`）、行情缓存上限（`marketDataCacheMaxMiB`）与 Canvas 性能分析开关（`enableCanvasProfiler`）。唯一键清单是 `DEFAULT_SETTINGS`；`ChartSettings` 没有字符串索引签名，键名错误在编译期失败。轴类型、显示侧、范围模式与百分比基准不属于图表设置，保存在 `LayoutWorkspace.axes`。

- `normalizeSettings` 只补齐默认值、丢弃未声明扩展键，不读取存储；业务扩展字段不属于布局配置。扩展字段必须显式声明在 `ChartSettingsExtensions`（当前只有 `preClose`），归一化只复制已声明扩展键，未声明键一律丢弃；扩展字段随内存设置保存但不进入布局文档，因此新增扩展字段不升级 `CHART_DOCUMENT_VERSION`。运行期按键取值集中在 `readSetting` / `writeSetting`。
- 布局只保存 `selectLayoutSettings` 的结果：`DEFAULT_SETTINGS` 中当前有值的键加 `colorPresetSettings`；空值不写入。新建布局以 `normalizeSettings()` 过滤后的全量默认设置初始化。
- 恢复布局时以 `selectLayoutSettings(document.settings ?? {})` 整份替换内核设置，缺失项回默认，不继承前一个布局；布局显式保存的设置随布局切换到。Vue 显式 `settings` prop 在控制器恢复布局后按声明字段覆盖内核设置。
- 界面提交直接更新内核，由布局管理器统一自动保存；工具栏、主题配色和性能分析开关读取内核设置，不维护第二份已应用设置，也不在挂载时回写默认设置。关闭自动保存后，设置修改需要显式保存布局才落盘。
- 原 `localStorage` 图表设置存储入口与分层读取逻辑不属于当前实现；设置只通过布局归档读写，没有独立设置存储、双写、旧键读取或迁移兼容路径。

### 5.2 当前归档形状与编解码

`LayoutArchive { documents: Record<id, NamedLayoutDocument>, activeId, autoSave }` 写入 `layouts` store 的归档键。当前 `layoutArchiveCodec` 只接受 `LayoutDocument.version === 2` 的归档：

- 外层要求 `documents` 为普通记录、`activeId` 为字符串、`autoSave` 为布尔；每个 `documents[id]` 的 `id` 必须等于键；归档必须包含 `default` 且 `activeId` 存在，否则整份归档解码失败。
- 文档校验要求 `version === CHART_DOCUMENT_VERSION`、`id`/`name` 为字符串、`workspaces.kline` 与 `workspaces.timeshare` 均有数组型 `instances`/`paneSpecs` 且 `axes` 的每个键以 `axis:` 开头并满足完整 `AxisConfig` 结构；`comparison` 若存在则校验 `previousScale` 与非空 `specs` 的品种字段；`interaction` 要求耐久工具合法、`groupMemory` 为记录、`magnetMode` 为 `off/weak/strong`、`continuousDrawing` 与 `globalDrawingLock` 为布尔。
- 编码直接返回归档快照；读取、更新、迁移后的写入都通过同一 codec。保存失败或解码失败的显式错误交由 `LayoutManager` / UI 呈现，不静默回退到默认归档。

`LayoutManager` 的归档生命周期与自动保存（600ms 防抖、视口/轴 250ms 静止合并、品种切换立即保存、恢复期间 `applying` 禁写、回填失败不置 `loaded` 从而不自动保存）见 [布局文档](../state/layout-document.md)。

### 5.3 归档恢复与合并规则

同一工作区第一次加载 `LayoutManager.load()` 时，先检查 `layouts` store 的迁移标记键：

1. 只读事务读取标记；标记已存在则跳过旧布局迁移。
2. 按归档键读取两个旧库：v1 文档库只认 `version === 1` 文档并走 v1 转换；旧布局库只认整数版本 `6..8` 的文档并先做图元迁移再走 v8 转换。旧库用 `indexedDB.databases()`（若可用）确认存在后才打开；库不存在时不创建空旧库。
3. 旧库记录不存在视为无该来源；记录存在但外层结构不合法或一条文档都转换不出来时，`readLegacyArchive` 抛出明确错误，迁移在事务外中止。
4. 来源转换成功后：v1 与 v8 合并时 v1 文档优先；v8 中与 v1 同 id 的文档改名为 `legacy-<id>`（冲突时继续追加 `-2`、`-3`…），名称追加 `（旧版）` 后保留；v8 独有布局追加；缺 `default` 时补一份 v2 默认布局。`activeId` 取 v1、v8、`default` 中第一个存在的，`autoSave` 取 `v1.autoSave ?? v8.autoSave ?? true`。
5. 随后在一个 `readwrite` 事务中再次检查标记（并发页面可能已完成），再读取当前归档键：
   - 已有 v2 归档且解码成功：已有文档优先，旧布局通过同一 `appendDocuments` 追加，冲突改名为 `legacy-*`；`activeId`、`autoSave` 保持已有值。
   - 已有 v2 归档但解码失败：保留原记录并直接返回，不写标记、不写归档；之后正常读取会报告损坏。
   - 没有当前归档且存在旧布局迁移结果：写入合并后的 v2 归档。
   - 两个旧来源都不存在：只在事务中写标记，随后由 `LayoutManager.load()` 创建默认归档。
6. 标记与迁移写入在同一事务提交；中途失败整体回滚，旧记录原样保留，不写默认 v2 归档。修复旧记录后可重试；`LayoutManager.initialize()` 捕获迁移/读取失败并写入 `layoutSaveError`，不把失败当空归档。

### 5.4 旧文档版本迁移

- **v1 文档**（`convertV1Document`）：只接受 `version === 1`，要求 `workspaces.kline` 与 `workspaces.timeshare` 均存在且分别可转换为工作区。工作区要求 `instances`、`paneSpecs` 数组；`axes` 中每个合法 `axis:` 键按 `scaleType` / `baseValue` / `rangeMode` / `range` / `side` 生成完整 `AxisConfig`（缺省字段由 `createAxisConfig` 写入）。实例每条只保留 `instanceId`、`indicatorId`、`paneId`、`ordinal`、`params`（均为必填且类型正确），可选 `hidden: true` 与结构完整的 `timeframeVisibility`；缺必填字段的实例跳过。pane 每条要求字符串 `id` 与有限数值 `ratio`，可选合法 `visible`、`minHeightPx`。公共字段 `settings` 经 `selectLayoutSettings` 过滤；`drawings` 原样复制为数组（不经过 v6/v7 图元迁移）；`favoriteIndicatorIds` 只保留字符串数组；`viewport` 保留合法 `{fromTime,toTime}` 有限区间；`systemObjects` 校验 `hidden`/`z`/`paneId` 形状；`interaction` 由当前默认工具栏与旧值合并校验。`currentSymbol` 若为 `null` 保留 `null`，合法对象保留 `source`/`instrumentId`/`symbol` 与可选序列选项，`unreadableSymbol` 存在时原样保留。
- **v6/v7/v8 旧布局**（`convertLayoutsDocument`）：版本必须是 `6..8` 的整数；将文档版本视为 `8` 并按来源版本链迁移 `drawings` 后走 v8 转换。v8 转换要求两个工作区都含合法数组；根据 `systemObjects.paneId['candle'] ?? paneId['plugin:candle'] ?? 'main'` 定位价格 Pane；旧轴键映射：
  - `object:plugin:candle` → `axis:<pricePane>:price`；
  - 已是 `axis:` 的键保持不变；
  - 更早的按 Pane 键：价格 Pane 映射到价格轴，其余 Pane 优先映射到该 Pane 首个指标的 `axis:<pane>:indicator:<indicatorId>`，没有实例时映射到 `axis:<pane>:drawing`；
  - `object:<instanceId>` 按实例定位其 Pane 的价格/指标组轴；未知键忽略。
  新轴表由 `paneScaleTypes`、`panePriceAxisModes`、`panePriceAxisRanges`、`axisBaseValues` 的键并集生成；每条轴补齐完整配置。旧主图价格轴的刻度/显示侧在 K 线工作区可由旧设置 `mainRightAxisTypeSetting` / `mainLeftAxisDisplaySetting` / `priceAxisPosition` 回退，分时工作区使用 `createAxisConfig` 默认；手动范围只接受有限且升序区间，否则保留 `manual: null`；百分比基准只在有限非零时写成 `manual`，否则 `auto`。轴只生成到实际存在的 Pane（加上价格 Pane）。工具栏 `interaction` 由当前默认工具栏与旧字段校验合并，未知工具回默认、`resumeMagnetMode` 只保留 `weak/strong`。
- **旧图元迁移链**（`migrateLegacyLayoutDrawings(drawings, fromVersion)`）：`fromVersion < 7` 先执行 v7 迁移，`fromVersion < 8` 再执行 v8 迁移；`fromVersion === 8` 原样返回输入引用。
  - v7：对已注册形状用 `resolveDrawingStyle(styleSpec(), style)` 补齐样式默认值；若旧图元没有显式 `style.fill`，在 v7 结果中移除该键交给 v8 的老默认填充逻辑。Fib 族旧参数（缺 `showRatios`）走形状参数 codec 迁移补默认参数，并把 `level:<ratio>` 标签按迁移后档位的 `ratio → index` 映射改成 `level:<index>`；找不到对应档位的旧标签丢弃，其他标签保留。未知形状原样保留。
  - v8：依次执行填充透明度并入颜色 alpha（`fillOpacity` 或旧默认填充形状 0.1；`fill: 'inherit'` / 缺省取描边色；删除 `fillOpacity`）、脚本箭头 `strokeStyle: arrow_left/arrow_right/arrow_both` 正交化为 `strokeStyle: 'solid'` 加 `arrow: start/end/both`、`parallel-channel` 的 `params.extend` 上移顶层并只接受 `left/right/both/none`、`label` 的 `labels.inside` 搬入 `text { value, align, verticalAlign: 'middle' }`、`position` 的 `params.showLabels` 改名 `showText`、`arc`/`curve` 补透明填充保持开放轮廓外观。未知形状仍按上述可匹配字段处理。
- **转换失败边界**：旧档整体不合法、一条文档都无法转换时抛出 `旧布局无法迁移：<databaseName>`，不写标记、不写 v2 默认归档；单条文档不合法则跳过，仍转换其余合法文档。任何迁移都只读取旧记录，不删除、不覆盖旧库。

## 6. 其他持久化域

### 6.1 指标模板归档

- 数据库 v1 → v2 的升级步骤对 `templates` store 的 `archive` 记录执行 `migrateTemplateArchiveToV2`：外层必须是含 `documents` 记录与字符串 `recentIds` 数组的普通对象；已存在 `schemaVersion` 时原样返回；无版本时补 `schemaVersion: 2`，保留模板原文、插入顺序与最近使用顺序。模板文档格式仍为 `INDICATOR_TEMPLATE_VERSION = 1`，`workspaces` 只需 `instances` 与 `paneSpecs`。
- 读取时 `decodeTemplateArchive` 只接受 `schemaVersion === 2` 的完整外层；无法识别时返回 `null`，由仓库抛损坏错误并拒绝读写，避免覆盖原记录。单条模板在使用时单独校验（`isNamedTemplate`）：版本、id 匹配、名称、两个工作区以及实例/pane 项字段完整；不兼容记录保留在归档里，列表显示不可用原因。
- `IndicatorTemplateManager`：保存同名模板只覆盖可识别文档，遇到不可识别同名记录拒绝并报原因；改名和应用只接受可识别模板；更新列表/最近使用时保留其他原始记录；不兼容模板仍可显式删除。写入在单事务内基于最新归档更新，提交成功后才广播并发布内存；串行队列保证本地操作与跨标签重读不倒序。
- 跨标签同步：同源同持久化范围用 `BroadcastChannel(scopedPersistenceName(databaseName) + ':archive-changes')`，只在首次操作时懒订阅；保存、改名、删除、更新最近使用在事务提交后发送固定的 `archive-changed` 标记，不携带数据。接收端在队列中重读 IndexedDB 并一起刷新列表与最近使用；不支持 `BroadcastChannel` 或广播失败只记录警告。打开模板菜单和 `applyTemplate` 都先重读归档，应用前模板不存在则抛错且不替换图表指标。
- 归档迁移追加规则：以后变更模板格式时在指标模板库的新升级步骤中迁移可识别旧文档并提交新版本；多步转换必须前后相接；无法迁移的文档保留原文供后续版本识别，不在读取路径做兼容猜测。

### 6.2 绘图模板

- 数据库 v1 → v2 的升级步骤用 `migrateStore` 遍历每个图元类型的模板数组：旧模板为带 `style` 且无 `settings` 的对象时，迁为 `{ name, settings }`；`style.stroke` / `fill` / `strokeWidth` / `strokeStyle` 写成 `style.*`（旧 `fill` 为字符串时乘 0.1 alpha）；`labelPosition` 为 `start/center/end` 时，`label` kind 写成 `text.align: left/right/center`，其他 kind 写成 `labels.position` 原值；已有 `settings` 的记录原样保留。
- 运行期 codec 对整份列表解码时过滤掉缺少非空 `name` 或 `settings` 不是普通对象的项，不对单个脏项抛整表损坏；写入前 `toPlainTemplate` 复制为纯对象，避免 Vue proxy 进入 IndexedDB。仓库按 `DrawingKind` 分键，`upsert` / `remove` 都在单个事务内基于当前列表更新，写入串行；`dispose` 关闭连接。

### 6.3 警报库

- `alertDatabase` 步骤 v2 删除未发布的旧单 store `alerts`，幂等创建 `rules`（`keyPath: 'id'`）与 `triggers`（自增主键）；步骤 v3 用 `migrateStore` 迁移规则中的旧周期/品种能力字段与触发记录中的旧周期写法（`migrateLegacyPeriod` / `migrateLegacyInstrument`）。不再存在的周期或能力不会由读取端兜底。
- 规则与触发记录分别存储、不是同一份文档：规则 `put`/`remove` 按 id 一行；触发 `append` 在一个读写事务内追加记录、按全局 `maxLogs` 倒序裁剪、需要时同事务写入 `once` 规则的 `completedAt`，事务提交后才更新触发信号与投递通知。规则内存更新与持久化走串行写入队列，持久化或投递失败统一交给 `onError`，不回退第二份内存存储；启动时从规则行和触发记录重建最近触发行与内存错误状态。业务逻辑见 [行情计算与警报](../architecture/calculation-hub-and-alerts.md)。

### 6.4 工作区、标签页与桌面窗口

标签页：

- 工作区标签库 `@363045841yyt/klinechart-desktop` 的 `workspaces` store，每个工作区键 `workspace:<id>` 保存 `{ tabs, activeTabId }`，条目只持久化稳定 `id` 与旧存档原样保留的 `spec?`；标题与图标由图表状态派生，仅在窗口内存映射，不写入存储。
- `openWorkspaceTabsStore` 每次操作（读取、`initialize`、`update`、`adopt`）都在一个 `readwrite` 事务内读取最新记录、校验、执行纯领域变更并写回；已存在记录格式无效时抛错并保留原记录。`initialize` 只在不存在记录时创建（缺省 `[createBlankTab()]`），空记录 `{ tabs: [], activeTabId: '' }` 表示移交完成且不会自动复活。`update` 对最新记录应用变更，无变化不写；`adopt` 在同一事务原子读写源与目标两个工作区，目标写入失败会回滚源删除，成功后目标追加/按落点重排并激活该标签，源为空时保留空记录。事务完成后不缓存可变快照，`dispose()` 关闭驱动连接；组件操作与重排由 `useWorkspaceTabs` 串行队列按调用顺序发布，失败保留错误并向调用方拒绝。
- 标签拖放输入只接受 JSON 对象中两个非空字符串 `fromWorkspaceId`、`tabId`；普通文本、null、数组、字段类型错误或空串直接拒绝，不调用标签操作。

桌面主进程窗口清单：

- `packages/desktop-electron/electron/window-store.ts` 在 `userData` 下维护 `window-workspaces.json`（`{ version: 1, workspaceIds: string[] }`）；文件缺失、损坏或字段不合法读取为空数组。保存先捕获 `workspaceIds` 副本，经临时文件写入后原子 `rename`，失败清理临时文件并返回给调用方；同一应用实例的保存与读取按调用顺序排队，单次保存失败不阻断后续保存，`flush()` 等待队列排空。主进程记录保存错误，退出前等待队列结束。
- `windows.ts` 维护存活窗口与工作区身份：打开窗口立即上报当前身份列表；普通关闭窗口在剩余窗口非空时更新清单，关闭最后一个窗口保留最后一份单窗口清单；`preserveSession()` 冻结退出前完整清单，之后 `closed` 不再逐个删除成员，`main.ts` 在 `before-quit` 中先冻结再等待 `session.flush()` 与后端/Agent 清理。窗口最大化/还原与标签拖出临时移交由主进程窗口集合与 IPC 处理；主进程不复制标签内容。
- 渲染进程按窗口查询参数中的 `workspaceId` 打开自己的标签库；数据库名、结构版本、store、键前缀和持久化范围沿用原定义，已有记录无需迁移。

标签与布局绑定：

- 标签 ID 同时作为图表的 `layoutStorageId` 和布局归档键的第二段（`['documents', tabId]`）。`WorkspaceContent` 在创建 `KlineWorkbench` 前传入 `restore-layout=true` 与 `layout-storage-id=tab.id`；布局管理器为每个标签独立读写归档，自动保存、具名布局切换、错误信号、`pagehide` 与销毁补写复用同一机制。标签切换只改变可见性，不销毁图表；标签移交保留同一 ID。关闭标签后不删除布局归档，避免关闭/移交异步竞态误删。独立挂载未传 `layoutStorageId` 时继续使用默认归档键。
- 旧标签记录中的 `spec` 字段只由 `readWorkspaceTab` 原样保留以兼容历史存档；当前布局恢复只读取 `LayoutDocument.currentSymbol`，不把标签摘要写回布局，也不使用旧 `spec` 初始化品种。旧 `spec` 或标题不会覆盖布局恢复出的品种、周期或指标。

## 7. 布局品种恢复

- `LayoutDocument.currentSymbol` 保存主品种的稳定选择：`source`、`instrumentId`、`symbol` 与序列选项（周期、复权、日期边界等），由 `layoutSymbolFromSpec` 从完整 `SymbolSpec` 去掉目录元数据 `instrument` 后生成；`SymbolSpec` 其余目录查询字段由 `source + instrumentId` 在运行时重新解析。旧布局迁移得到的 `currentSymbol` 同样是该形状，`unreadableSymbol` 原样透传。
- `ChartMarketCommands.applyLayout` 先解析品种再提交：若调用方显式传 `SymbolSpec` 则直接用它；若 `unreadableSymbol` 存在或 `currentSymbol` 缺少 `source` / `instrumentId`、周期或复权非法，设置 `selectionError` 并把布局的界面部分恢复到空品种上，同时保存未解析选择。`currentSymbol === undefined` 沿用当前品种；`null` 清空主品种；合法选择先复用当前图表同 `source + id` 的 instrument，否则通过数据源目录解析（有 `catalog.resolve` 用稳定 ID；旧协议按 `symbol` 搜索并只接受 `id` 与 `source` 都匹配的候选）。解析与恢复在同一个 batch 中先提交品种身份再应用布局，因此身份变化清空旧手动范围后，文档携带的手动范围成为最终值。
- 新选择或新布局切换会中止前一次品种解析的 `AbortController`；过期应答不提交。目录查询或品种解析失败时，布局仍立即恢复界面部分（工作区、设置、绘图、轴、视口），当前主品种在这次失败恢复中为空；错误写到 `selectionError`，未解析选择由 `ChartMarketCommands.withUnresolvedSymbol` 保留在导出结果中，不写成 `currentSymbol: null`。`retryLayoutSymbol()` 只重试已保存的未解析选择；创建新布局也保留未解析身份，避免离线编辑覆盖。

## 8. 持久化检查清单

- [ ] 新增持久化数据属于已有 `DatabaseDefinition` 或 `createLocalStoragePersistence` 编解码边界；库名/store/键/版本与格式集中声明，不散落字符串。
- [ ] 结构变更只追加递增的 `MigrationStep`；数据回填用 `migrateStore` 或显式游标迁移，只写变化记录，多步转换按顺序衔接，迁移不依赖网络。
- [ ] 文档格式变化同步提升格式版本并严格解码；运行时与解码器只认识当前版本。
- [ ] 旧存储迁移使用独立只读来源；只有全部所需迁移成功才提交结果/marker；失败保留旧记录且不写默认数据；冲突文档改名保留而不是覆盖。
- [ ] 解码失败不能被当作空数据或默认值交付；读取失败、损坏、阻塞、释放、版本错误使用 `PERSISTENCE_ERROR_CODES` 对应错误。
- [ ] 自动保存/延迟写入的失败可观测；显式保存失败向调用方拒绝；释放时等待队列或补写快照，关闭驱动连接。
- [ ] 浏览器新存储通过 Core 原语或 `scopedPersistenceName` 应用工作区命名空间；不修改浏览器全局 API，不自动迁移旧共享数据。
- [ ] 布局文档只通过布局管理器和单一数据库归档保存；设置、作品与业务数据不建立第二套存储、双写或旁路读取。
- [ ] 持久化、迁移与恢复契约变更同步更新本文、对应设计文档与测试。
