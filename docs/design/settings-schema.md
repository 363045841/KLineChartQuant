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

- `SettingField`：`path`、`label`、`kind`、`tab`、`group`、`when`、`options`、`min/max/step`、`level`、`persistable`、`batchable`。
- `SettingsSchema`：`fields` 加可选的 `presets`；页签与分组从字段顺序推导，不再单独维护。
- `SettingsPreset`：命名动作，携带一份完整 `SettingsPatch`；UI 只渲染按钮，不保存预设状态。
- `SettingsPatch`：用户实际改动的路径集合；未声明路径直接报错。
- `settingsVisible` / `sharedSettingFields` / `settingsValuesEqual` / `readSettings`：条件显隐、多选交集、值比较与混合值统一实现。

控件类型是封闭枚举：`boolean | number | select | color | text | textarea | lineStyle | levelList | labels | points | timeframe`。新增控件只扩展枚举并在渲染层实现一次，不在具体设置域里加分支。

输入控件的提交时机统一在控件层：文本/数字默认在 `change`（失焦或回车）提交，表单字段不声明提交时机；`live` 只用于聊天输入、实时校验等受控输入，必须显式开启。

### 样式契约

图元样式也走一份声明：`StyleFieldSpec` 同时给出路径、控件、分组、默认值、min/max/step 与线型选项。

- `styleSpec().defaults()` 由字段推导，不另外维护默认样式对象；
- `styleSettings()` 只把同一份字段映射成 `SettingField`；
- `applyStyleSetting()` 用字段上的约束校验，不再维护第二套范围；
- `resolveDrawingStyle()` 在创建/导入/写入边界补齐默认值，`DrawingObject.style` 对非继承字段始终完整；
- `fill`、`textColor` 的 `inherit` 表示跟随描边色，显式区别于数值默认值；
- 契约测试遍历所有内置 kind，断言默认值覆盖全部声明字段，且设置面板约束与写入校验一致。

`levelList` 的编辑能力由字段自己的 `level` 声明：`labelEditable` 决定是否显示标签输入，`layout` 选择两列网格或逐行编辑。比例始终可编辑。

## Fibonacci 参数面板

- 档位身份是数组索引 `level:<index>`；比例只参与几何，可以编辑。
- 回撤、扩展、趋势扩展共用完整档位梯子与显示参数：`showRatios`、`showPrices`、`background`、`labelSide`；回撤额外声明 `reverse`。
- 回撤预设（经典 / 扩展 / OTE）声明为 `SettingsSchema.presets`，一次 patch 同时写 `params.levels` 与 `params.reverse`。
- 档位颜色、默认启用集合、预设梯子只在 Core 的 `shape/fib.ts` 声明；Vue 不复制任何配色或比例表。
- 布局第 7 版迁移同时补齐完整样式、把旧 `level:<ratio>` 标签改成索引，并把缺失 `reverse` 的旧回撤迁移为旧方向（0 档在第一个锚点）。第 8 版迁移把填充透明度并入颜色 alpha、箭头与线型正交化、延伸与文字内容各收成一份；运行时只认迁移后的形状，详见 `drawing-settings-ssot.md`。

## 图元接入

- `DrawingType.settings()` 由 `shape/settings.ts` 统一拼装：样式能力（描边/填充/文字）、参数 codec 的 `fields()`、标签、点位、可见性。
- 页签归属按语义固定：文字内容（`labels` / `text` / 图标 glyph）、文字排版（对齐/标签侧）、文字外观（`style.textColor` / `fontSize` / `bold` / `italic`）与纯文字显示开关全部进「文本」页；几何、数据与线条开关留在「参数」页。只画线、区域或轮廓的图元用 `defaultStyleSpec({ text: false })` 声明无文字能力，设置里不出现「文本」页。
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
