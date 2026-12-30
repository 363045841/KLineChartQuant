# 设置 Schema 与通用设置表单

本文规定图元、指标、图表与宿主表单共用的设置声明、读取、编辑与写入契约；不重复各领域字段清单，字段以各领域 `SettingsSchema` 与 `packages/core/src/foundation/settings/types.ts` 为准。持久化字段归属见 [浏览器持久化与迁移](../persistence/persistence.md)。

## 数据流

设置是一条自下而上的声明链，而不是一组弹窗：

1. 领域对象实现 `settings(): SettingsSchema`，返回 `SettingField[]`。
2. 字段用点路径 `path` 定位当前值，读取由领域绑定实现；`readSettings` 为多个目标生成声明、当前值与混合路径集合。
3. UI 只产生 `SettingsPatch = Record<path, value>`，不拼完整模型快照。
4. 领域绑定在数据流顶端校验 patch、归一化并一次提交；非法路径或非法值直接抛出领域错误，渲染层不吞错。

```text
领域模型 ── settings() ──► SettingsSchema ──► 通用 SettingsForm ──► SettingsPatch
     ▲                                                                    │
     └──────────────────── 领域 applySettings(patch) ◄────────────────────┘
```

## 契约

唯一入口是 `@363045841yyt/klinechart-core` 的 `foundation/settings`：

- `SettingKind` 是封闭枚举：`boolean | number | select | color | text | textarea | lineStyle | levelList | labels | points | timeframe | positionLevels`。新增控件只扩展枚举并在渲染层 `SETTINGS_CONTROLS` 实现一次，不在具体设置域里加分支。
- `SettingField` 字段：`path`、`label`、`kind`、可选 `tab`、`group`、`when`（路径值命中集合的条件列表）、`requiresLogScale`、`disabled`、`tooltip`、`placeholder`、`secret`、`options`、`min` / `max` / `step`、`level`（`levelList` 必填的 `LevelListEditor { labelEditable, layout: 'cells' | 'rows' }`）、`persistable`（缺省 `true`）、`batchable`（缺省 `true`）、`templateOnly`。`LevelListSettingField` 为 `kind: 'levelList'` 的强类型版本。
- `SettingsSchema`：`fields` 加可选 `presets`；页签顺序由字段声明顺序推导（`settingTabs` / `fieldsForTab`，缺省归入默认页「设置」），分组标题来自字段 `group`。
- `SettingsPreset`：命名动作，携带一份完整 `SettingsPatch`；UI 只渲染按钮，不保存预设状态。
- 通用工具：`settingVisible` / `withAxisAvailability` / `settingTabs` / `fieldsForTab` / `sharedSettingFields` / `settingValuesEqual` / `readSettings` / `readSettingPath` / `writeSettingPath` / 混合值哨兵 `MIXED`。`sharedSettingFields` 只保留全部 schema 共有的 `batchable !== false` 字段，顺序与类型以首个 schema 为准；不一致值读作 `MIXED`。
- `SettingsForm` 只显示 `settingVisible` 为真且非 `templateOnly` 的字段；`secret` 只控制输入外观，值仍由领域绑定管理。`templateOnly` 字段由复合编辑器或模板投影编辑，不生成独立控件。输入控件的提交时机统一在控件层：文本/数字默认在 `change`（失焦或回车）提交，`live` 只在聊天输入、实时校验等受控输入显式开启。

## 图元样式与设置接入

- 样式字段只有一个目录 `DRAWING_STYLE_FIELDS`（`stroke` / `strokeWidth` / `strokeStyle` / `arrow` / `fill` / `textColor` / `fontSize` / `bold` / `italic`），每个 `StyleFieldSpec` 同时声明路径、控件、分组、默认值、范围与选项；`defaultStyleSpec` 按形状能力选择字段并推导默认样式，`styleSpec().defaults()`、设置面板约束、模板与 Agent schema 共用这一份目录。
- `resolveDrawingStyle` 在创建、导入和写入边界补齐默认值；`fill: 'inherit'` 解析为描边色加默认填充透明度，`textColor: 'inherit'` 解析为描边色，归一化后 `DrawingObject.style` 对非继承字段始终完整，不留给渲染层兜底。
- `DrawingType.settings()` 在 `shape/base.ts` 统一拼装：参数 codec 的 `fields()`、可选 `extend`、`styleSettings(styleSpec())`、形状附加样式字段、文字内容/标签/坐标/可见性。页签固定按语义归属：参数默认在「参数」页；文字内容（`labels` / `text` / 图标 glyph）、文字排版与文字外观（`style.textColor` / `fontSize` / `bold` / `italic`）进「文本」页；只画线、区域或轮廓的图元用 `defaultStyleSpec({ text: false })` 声明无文字能力，不出现「文本」页。
- 路径约定：参数 codec 字段以 `params.` 开头，样式字段以 `style.` 开头，标签、文字、锚点、周期可见性与显隐/锁定是根字段。`applyDrawingSettings(drawing, patch)` 按字段声明校验样式，参数走严格 codec，标签/文字/锚点按当前 kind 与锚点槽位校验，未知路径直接抛 `INVALID_PARAM` 并带 `field` 细节。
- `DrawingDocument.applySettings(ids, patch)` 在多选时先取 `drawingSettingsSchemaFor(drawings)` 的共有字段，再原子写入全部目标并作为一次历史提交；包含 `anchors` 的 patch 遇锁定图元整批拒绝。`DrawingHistory.run` 记录一次变更（前后差异对象、顺序、选择），嵌套变更被拒绝；未变化的 patch 不产生历史步骤。
- `levelList` 的编辑能力由字段自己的 `level` 声明：`labelEditable` 决定是否显示标签输入，`layout` 选择两列网格或逐行编辑；档位比例始终可编辑。Fib 族的档位身份是数组索引 `level:<index>`（比例可编辑但标签仍指向同一条水平线），回撤/扩展/趋势扩展共用完整档位梯子与显示参数 `showRatios`、`showPrices`、`background`、`labelSide`，回撤额外声明 `reverse`。回撤预设（经典 / 扩展 / OTE）声明为 `SettingsSchema.presets`，一次 patch 同时写 `params.levels` 与 `params.reverse`；档位颜色、默认启用集合与预设梯子只由 `shape/fib.ts` 声明，Vue 不复制配色或比例表。
- 模板是 `persistable !== false` 字段的快照（`persistableDrawingSettings` / `templateMapping`）：`labels`、`anchors`、`visible`、`locked`、`timeframeVisibility` 及定位计划价位等字段显式标记 `persistable: false`；应用模板与手工编辑走同一个 `applySettings` patch 契约，模板里对当前 schema 不可用的字段被丢弃。

## 图元设置弹窗

`DrawingSettingsDialog` 按 `settingTabs` / `fieldsForTab` 渲染「参数 / 文本 / 样式 / 坐标 / 可见性」页，读取来自 Core 的唯一设置来源：`ChartController.getDrawingSettings(ids)` 与 `drawingSettingsKey`（合并轴配置、显示范围、品种、周期等依赖），Vue 只订阅该派生来源并重读 `SettingsReading`（`useEditingDrawingSettings`）。

- 字段修改、预设与模板应用都立即发出 `SettingsPatch`：`DrawingSettingsDialog` 更新直接 `emit('apply', { [path]: value })`，控制器调用 `DrawingCommands.applySettings` 经 `DrawingHistory.run` 一次提交为一步历史；弹窗不保存草稿或第二份快照，关闭弹窗不回滚已提交修改。
- 多选只展示全部目标共有的 `batchable` 字段；取值不一致显示混合，首次编辑统一写入。
- 模板保存/应用/删除由 `useCanvasDrawingTemplates` 对接 `DrawingTemplateStore`，只保存 `persistable` 字段；模板字段映射与 `persistable` 契约见 `engine/drawing/template/impl/templateMapping.ts`。

## 其他设置域

- 指标与警报的 `IndicatorInputDef` 复用 `SettingField` 并收窄 `kind`（number/select/boolean/color/text），参数弹窗 `ParamsDialog` 复用 `SettingsForm`。
- 图表设置的 `SettingItem` 复用 `SettingField` 并把 `kind` 收窄为 `boolean | select | number`，`DEFAULT_SETTINGS` 的键改为 `path`，显示条件改为通用 `when`；运行时通过 `readSetting` / `writeSetting` 按数据键读取/写入。图表设置的持久化、默认值与扩展字段规则见 [浏览器持久化与迁移](../persistence/persistence.md)。
- 宿主表单（如 Provider 配置）只需提供 schema 与读写绑定，密钥字段用 `secret` 控制输入外观。

## 验证边界

- 契约与写入：`engine/drawing/model/__tests__/drawingSettings.test.ts`、`styleSchema.test.ts`、`shape/__tests__/fibSettings.test.ts`、`settingsTabs.test.ts` 覆盖默认值、范围约束、Fib 预设/档位身份与页签归属。
- 历史与多选：`DrawingHistory.test.ts` 与 `DrawingDocument.test.ts` 覆盖一次提交一步历史、锁定拒绝与多选共有字段。
- 渲染与表单：`DrawingSettingsDialog` 按 schema 渲染并由组件测试断言 patch 提交；类型门禁由 `pnpm type-check` 覆盖 app 与 vitest 两套 tsconfig，测试替身必须实现完整契约。
