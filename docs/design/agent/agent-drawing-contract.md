# Agent 图元契约：复用领域模型

## 背景

Agent 工具曾自行维护一套图元字段与校验：独立的创建/补丁/快照类型、手算的标签目标集合与 `level:\d+` 特判、在命令层预解析 `params` 并在命令层合并标签。结果是与领域模型持续漂移：`label` 与文字类图元的内容字段 `DrawingText` 没有暴露给 Agent，`params` 的未知键被静默丢弃，标签目标在 schema 与领域层各校验一遍。

## 决策：Agent 只是领域图元系统的协议适配层

1. **契约复用**：`ChartAgentDrawingCreateInput` / `ChartAgentDrawingPatch` 从领域 `CreateDrawingInput` / `UpdateDrawingPatch` 派生，只把 `paneId` 换成显示行 `row`、把锚点时间换成 RFC 3339。`ChartAgentDrawingSnapshot` 直接 `Omit` 领域 `DrawingObject` 的内部字段（`paneId` / `workspaceId` / `symbolKey` / `ownerId` / `xloc` / `anchors`）并补 `row`，字段从 `DrawingObject` 自动传播。
2. **字段语义归领域**：`UpdateDrawingPatch` 是领域声明式更新契约，包含 `text`，`labels` 按目标合并（省略保持、`null` 删除），`text` 按字段合并（省略排版字段沿用当前值或种类默认值）。`DrawingDocument` 在创建与更新边界统一调用同一个严格输入层校验参数、文字、标签与周期可见性。
3. **参数唯一来源**：参数键从形状 `params.fields()` 派生，未知键在进入领域层的边界直接报错；具体类型与范围由标量声明同时生成校验器和约束文案（`Parameter '<field>' for '<kind>' must be <expected>.`，details 带 `kind / field`）。档位字段使用同一格式与 `levels[i].<field>` 路径。命令输入使用 `parseInput` 严格拒绝未知嵌套字段；持久化归一化使用 `parse` 忽略未知字段，只归一化已知形状。完整布局归档由 `CHART_DOCUMENT_VERSION` 版本门拒绝未来文档；直接 `replaceDrawings`/`importDrawings` 属于当前版本图元快照，未知字段按持久化宽容策略忽略。标签目标只按形状 `labelTargetSpecs(kind, params)` 校验一次；没有目标的种类报 `has no label targets`，不再以 `none` 作为可被误认的占位词。文字内容只走 `DrawingText`；`labels` 只表示几何元素上的命名标签。
4. **工具 schema 只声明协议形状**：样式字段仍从样式目录派生，标签 schema 只校验 `{ text, position, side? }` 值与 `null`，不再硬编码按种类的目标集合或 `level:`；文字、参数与周期可见性由领域边界校验。`create` 与 `update` 都接受 `text`，`drawings_list` 投影包含 `params`、`labels`、`text`、`extend` 等模型字段。
5. **Agent 与 UI 等权**：用户能在设置面板改的图元字段，Agent 通过同一领域契约可读写；两侧共享同一份结果与错误语义。

## 不变量

- 领域形状新增字段或种类能力时，Agent 快照与写入口不需要补第二遍字段清单。
- 标签目标的允许集合只在 `drawingLabelTargets` 计算一次；工具描述只是同一函数的可读投影。
- 未知参数键、非法文字、非法标签目标与缺失参考周期的周期可见性都在领域边界显式失败，不静默降级。
- 图元写入仍只经 `DrawingCommands`，不绕过历史与重绘调度。
