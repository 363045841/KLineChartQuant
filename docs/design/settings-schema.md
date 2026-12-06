# 设置 Schema 设计决策

## 背景

图元、指标、图表与宿主表单此前各自维护一套设置契约和一套弹窗渲染逻辑：

- 图元样式是 `DrawingStyleKey[]`，参数是 `ParamField`，文本是 `labels`，三者分别写入；
- 指标参数是 `IndicatorInputDef`，图表设置是 `SettingItem`，字段名、控件类型和显隐条件互不相同；
- 每个设置域都在 Vue 组件里手写 `if/else`，新增字段必须同时改 Core、弹窗和事件处理。

结果是能力由 UI 的“特判”决定，而不是由数据模型决定：通道的 `extend`、仓位方向等参数在 codec 中存在，却因为 `ParamField` 没有 `select` 而无法展示；模板只能保存四个样式字段；多选只能批量改样式。

## 决策

设置是一条自下而上的声明链，而不是一组弹窗：

1. **声明**：领域对象实现 `settings(): SettingsSchema`，返回 `SettingField[]`。
2. **读取**：字段用点路径 `path` 定位当前值，读取逻辑由领域绑定实现。
3. **编辑**：UI 只产生 `SettingsPatch = Record<path, value>`。
4. **写入**：领域绑定在数据流顶端校验 patch、归一化并一次提交；UI 不拼完整模型快照。

```text
领域模型 ── settings() ──► SettingsSchema ──► 通用 SettingsForm ──► SettingsPatch
     ▲                                                                    │
     └──────────────────── 领域 applySettings(patch) ◄────────────────────┘
```

## 契约

`packages/core/src/foundation/settings` 是唯一入口：

- `SettingField`：`path`、`label`、`kind`、`tab`、`group`、`when`、`options`、`min/max/step`、`persistable`、`batchable`。
- `SettingsSchema`：只包含 `fields`；页签与分组从字段顺序推导，不再单独维护。
- `SettingsPatch`：用户实际改动的路径集合；未声明路径直接报错。
- `settingsVisible` / `sharedSettingFields` / `readSettings`：条件显隐、多选交集与混合值统一实现。

控件类型是封闭枚举：`boolean | number | select | color | text | textarea | lineStyle | levelList | labels | points | timeframe`。新增控件只扩展枚举并在渲染层实现一次，不在具体设置域里加分支。

## 图元接入

- `DrawingType.settings()` 由 `shape/settings.ts` 统一拼装：样式能力（描边/填充/文字）、参数 codec 的 `fields()`、标签、点位、可见性。
- 参数 codec 的字段路径以 `params.` 开头；样式字段以 `style.` 开头；标签、锚点、周期可见性是根字段。
- `applyDrawingSettings(drawing, patch)` 是唯一写入函数：样式逐字段校验，参数走现有严格 codec，标签与锚点按当前 kind 校验，未知路径直接抛错。
- `DrawingDocument.applySettings(ids, patch)` 在多选时先求共有 schema，再原子写入并作为一步历史提交。
- 模板是 `persistable` 字段的快照；应用模板与手工编辑走同一个 patch 契约。

## 其它设置域

- 指标/警报的 `IndicatorInputDef` 直接扩展 `SettingField`，参数弹窗复用 `SettingsForm`。
- 图表设置的 `SettingItem` 直接扩展 `SettingField`，`DEFAULT_SETTINGS` 的键改为 `path`，显示条件改为通用 `when`。
- 宿主表单（Provider 等）只需要提供 schema 与读写绑定；密钥字段用 `secret` 控制输入外观，值仍由宿主绑定管理。

## 迁移规则

- 不保留旧接口的兼容层：删除 `ParamField`、`StyleSpec.editable()`、`getBatchStyleKeys`、`updateBatch`、`ParamItem` 与旧模板字段。
- 领域层负责校验，渲染层不吞错；非法路径或非法值直接抛出领域错误。
- 模板只保存 `persistable` 字段，文字内容、锚点、显隐与锁定不进入模板。
- 多选只展示全部目标共有的 `batchable` 字段；取值不一致显示“混合”，首次编辑统一写入。

## 实时预览事务

图元设置采用“实时预览 + 确认提交 / 取消回滚”：

- `DrawingHistory` 持有唯一预览状态 `previewBefore`；非 null 即处于预览中，不再另设布尔字段。
- 预览期间 `DrawingDocument.applySettings` 直接写文档，不经过 `history.run`，因此实时生效但不产生中间历史。
- 自动保存订阅 `layoutInputs.drawings` 时查询 `history.isPreviewing()`，预览中跳过；commit/cancel 结束后由 Controller 触发一次保存。
- UI 只发 `preview / confirm / cancel`：打开时 `begin`，字段修改时 `preview`，确定时 `commit`，取消/X/Esc 时 `cancel`。
- Vue 层不保存第二份草稿或快照；`reading.values` 就是当前实时值。

## 验证

- 契约与写入：`DrawingDocument.applySettings`、`applyDrawingSettings`、模板映射的单测。
- 预览事务：`DrawingHistory` 的 preview 单测覆盖“实时生效不记历史、提交合并一条、取消恢复快照”。
- 渲染：`DrawingSettingsDialog` 按 schema 渲染样式/参数/文本页，并以 `path` patch 断言提交。
- 类型门禁：`pnpm type-check` 覆盖 app 与 vitest 两套 tsconfig；测试替身必须实现完整契约。
