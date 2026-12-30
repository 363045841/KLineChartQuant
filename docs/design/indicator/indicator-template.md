# 指标模板

本文规定指标模板的领域模型、提取/保存/应用、存储迁移与界面协作边界；不覆盖布局文档本身（布局是整张图表的快照）。

## 模型与 API

- 模板把「当前图表在两个数据视图用的指标组合」保存为具名快照：每个视图的 `instances`（`IndicatorInstanceConfig` 的 `instanceId / indicatorId / paneId / ordinal / hidden? / timeframeVisibility? / params`）与 `paneSpecs`（窗格顺序与高度）。`TemplateWorkspace = Pick<LayoutWorkspace, 'instances' | 'paneSpecs'>`（直接投影布局类型，不重复定义字段）；`TemplateWorkspaces` 包含 `kline` 与 `timeshare` 两个视图。商品、周期、图表设置、绘图、视口、价格轴和系统图层不属于模板。
- 模板文档 `IndicatorTemplateDocument`：`{ version: 1, workspaces }`；归档中的具名模板 `NamedIndicatorTemplate` 追加 `id` 与 `name`。归档 `IndicatorTemplateArchive`：`{ schemaVersion: 2, documents: Record<id, unknown>, recentIds: string[] }`（同名模板不生成重复身份，最近应用记录去重最新在前）。归档原始记录按 `id` 保留，列表/应用时再按文档结构识别。
- `IndicatorTemplateApi`（`ChartController extends IndicatorTemplateApi`）提供只读信号 `templates`（列表摘要，按写入顺序稳定）、`recentTemplateIds`、`currentIndicators` 与操作 `listTemplates / saveTemplate / renameTemplate / deleteTemplate / applyTemplate`：
  - `IndicatorTemplateSummary`：`id / name / labels / instanceCount / unavailableReason?`；`labels` 取定义 `name` 元数据按出现顺序去重，同定义多实例显示为「名称 x N」。
  - `currentIndicators`：当前图表两个视图用户指标按定义汇总的 `{ id, label, count }`，与模板摘要共用 `summarizeIndicators`。
  - `applyTemplate` 返回 `{ applied, skipped }`：`applied` 为模板中指标实例总数（`countWorkspaceInstances`），`skipped` 为模板引用但当前无法注册的定义 ID（去重保序）。

## 提取、保存与过滤

- `extractTemplate(workspaces)` 只复制 `instances` 与 `paneSpecs` 到 `TemplateWorkspaces`；`selectTemplateIndicators(workspaces, indicatorIds?)` 按定义 ID 过滤实例，并移除没有保留实例引用的副图 `paneSpecs`（主图 `main` 始终保留）；`indicatorIds` 为 `undefined` 时保留全部。保存对话框的指标可关闭胶囊只影响本次保存，不修改当前图表。
- `saveTemplate({ name, indicatorIds? })`：名称去空白后不能为空；同名时覆盖可识别的既有模板（复用原 id，不新增副本）；同名记录不可识别时拒绝覆盖（报错说明原因）；否则生成新 UUID。只写入归档，不改图表。
- `renameTemplate({ id, name })`：目标必须存在且可识别，名称去空白后不能为空，与其他模板重名时拒绝；不改变模板在列表中的写入顺序。`deleteTemplate({ id })`：目标必须存在；删除文档并从 `recentIds` 移除，允许删除不可识别记录。
- 模板名称在归档中唯一；列表条目只暴露摘要，不复制文档内容；不把当前图表指标自动写回模板。

## 应用模板

`applyTemplate({ id })`：

1. 先读取存储最新归档（刷新列表/最近使用），`requireTemplate` 校验存在且文档结构完整（`isNamedTemplate`：版本 1、id/name 合法、两个视图的 `instances/paneSpecs` 结构完整）；模板缺失或不可识别在修改图表前报错。
2. 收集模板两个视图引用的定义 ID，经注入的 `loadIndicators` 先加载实现；随后 `findMissingIndicators(definitions, workspaces)` 判定仍缺失的定义 ID，交回 `skipped`。
3. `applyIndicators(workspaces)` → `chart.applyIndicatorTemplate` → `kernel.applyIndicatorTemplate`：在一个 `batch()` 中调用 `indicator.actions.restoreWorkspaces`、`pane.actions.restoreWorkspaces` 并 `setDataView(当前视图)`，与布局恢复语义相同；当前商品、周期、设置、绘图、视口、价格轴（`axes` 保留当前偏好）不变，系统图层不进入模板。
4. 模板引用但未注册的定义实例仍留在配置中由运行时跳过，并在下一次注册后参与投影；`skipped` 列出定义 ID，界面仅在 `skipped` 非空时提示「已恢复 N 个指标，M 个无法加载：a、b」，全部可加载时不弹提示。
5. 最近使用：`recentIds` 将模板 ID 置顶去重并截到 10 条；若在加载定义期间模板已被其它标签页删除，不写回最近记录（`updateArchive` 保持原归档），但已应用的实例组合不回滚。

## 存储与迁移

- 模板与布局分开存储：数据库 `@363045841yyt/klinechart-indicator-templates`（object store `templates`，归档键 `archive`）；布局仍存于 `@363045841yyt/klinechart-chart-documents-v2`。两者生命周期分开，切换布局不影响模板。
- 归档版本常量 `INDICATOR_TEMPLATE_ARCHIVE_VERSION = 2`，模板文档版本 `INDICATOR_TEMPLATE_VERSION = 1`。
- IndexedDB 升级事务：v1 创建 `templates` store；v2 在升级事务内读取 `archive` 键，对符合外层结构且缺少 `schemaVersion` 的旧归档写入 `schemaVersion: 2`，原样保留 `documents`、`recentIds`。模板文档内容版本仍为 1；同版本文档格式变化时在模板库升级事务内迁移可识别旧文档并提交新版本，多步转换前后衔接，无法迁移文档保留原文供后续版本识别。
- `decodeTemplateArchive` 只接受外层结构完整且 `schemaVersion === 2` 的归档；不合法记录返回 `null` 交由 `DocumentStore` 拒绝读写（读取任务报 `PERSISTENCE_CORRUPT`，写入拒绝，以保护已有数据不被空快照覆盖）。`isNamedTemplate` 在列表投影与 `rename/apply` 时单独校验单条文档，不可识别文档在归档中保留并通过摘要 `unavailableReason` 暴露原因。
- 所有归档读取/写入经 `IndicatorTemplateManager` 的串行队列与 `foundation/persistence` 的 `DocumentStore`（单事务 `update`）执行，并发操作不互相覆盖；读取失败不阻断图表创建（`initialize` 失败只记录错误，列表保持空），操作失败向调用方抛出并由界面提示。销毁时关闭广播连接与存储，不补写模板。
- 跨标签页刷新：同一持久化作用域通过 `BroadcastChannel`（`${scopedPersistenceName(db)}:archive-changes`）在 `updateArchive` 提交后广播 `archive-changed`；接收端在自身串行队列中重读 IndexedDB 并一起更新列表/最近使用。广播不可用或遗漏时，打开模板菜单（`listTemplates`）与 `applyTemplate` 都会先显式读归档；图表销毁时关闭订阅。
- 迁移链与存储契约的通用部分（DocumentStore 事务、IndexedDB 版本升级）见 `packages/core/src/foundation/persistence/` 源码；本文件保留模板库名、迁移链与业务语义。

## 界面协作

- Vue `useIndicatorTemplates` 只消费 `controller.templates / recentTemplateIds / currentIndicators` 并调用 API；`busy/error/message` 是 UI 瞬时状态，不缓存模板数据。`recentTemplates` 按 `recentIds` 过滤仍存在的摘要，最多展示 `RECENT_VISIBLE_LIMIT = 5` 条（Core 归档上限为 10）。
- 模板入口与指标选择器共用公共 Navigator 弹层/History；模板页支持搜索、按名称重命名、删除、应用，指标页显示保存与打开入口及最近列表。名称保存/重命名对话框显示当前可见指标胶囊；界面只展示列表摘要，不持有第二份归档状态。
- 系统图层由图表视图拥有，不属于指标状态，天然不进入模板提取与应用。
- 模板链路不额外限制副图数量；应用模板走布局恢复路径，不重复添加校验。

## 相关文件

- `packages/core/src/engine/indicatorTemplate/types.ts` — 契约
- `packages/core/src/engine/indicatorTemplate/impl/templateManager.ts` — 归档管理与串行操作
- `packages/core/src/engine/indicatorTemplate/impl/templateExtract.ts` — 提取/过滤工作区
- `packages/core/src/engine/indicatorTemplate/impl/templateSummary.ts` — 摘要与缺失定义
- `packages/core/src/engine/indicatorTemplate/impl/templateArchiveCodec.ts` — 归档编解码与文档校验
- `packages/core/src/engine/indicatorTemplate/impl/indicatorTemplateDatabase.ts` — IndexedDB 迁移
- `packages/core/src/foundation/persistence/impl/documentStore.ts` — 布局与模板共用 DocumentStore
- `packages/core/src/engine/state/chartStateKernel.ts` — `applyIndicatorTemplate`
- `packages/vue/src/components/indicator/template/impl/`、`packages/vue/src/composables/indicator/useIndicatorTemplates.ts` — 界面
