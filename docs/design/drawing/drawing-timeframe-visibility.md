# 图元时间周期可见性

本文规定绘图图元只保存一条周期可见性规则的模型、求值与写入边界；不覆盖指标周期可见性（见指标可见周期语义）。

## 规则模型

图元只保存**一条可见性规则**，不保存周期清单：

```ts
type DrawingTimeframeVisibility =
  | { mode: 'all' }
  | { mode: 'above' | 'below' | 'current'; period: string }
```

- `period` 是用户选择规则时的当前图表周期，作为比较参考。
- `above`：当前周期大于等于参考周期时可见（含参考周期）。
- `below`：当前周期小于等于参考周期时可见（含参考周期）。
- `current`：只在参考周期可见。
- `all`：所有周期可见。旧数据缺省该字段时按 `all` 求值；新建图元由公共构造入口 `createDrawingObject` 显式写入 `{ mode: 'all' }`，初始状态不依赖消费层兜底。

规则在消费时求值，不把“用户当时看到了哪些周期”预先展开成数组；新增/删除周期档位不需要迁移图元数据。

## 求值

`isDrawingVisibleInPeriod(visibility, period)` 是唯一求值入口（导出为 `engine/drawing/model/impl/drawingTimeframeVisibility.ts`，实现来自 provider 的 `isVisibleInPeriod`），使用 `plot-contracts` 的 `compareKLinePeriod`：

- 比较规则只由周期解析器提供，绘图模块不维护顺序表或分类表。
- 非法周期在配置写入/解析边界（`parseTimeframeVisibility`）拒绝，不在可见性求值中静默当作 `false`。
- 分时使用独立 `workspaceId`，不参与这套周期规则；分时视图不展示该菜单项。

## 过滤入口

`DrawingScope` 统一承载 `workspaceId / symbolKey / period / paneId`（`model/types.ts`），`isDrawingInScope()` 是唯一可见性谓词：

```ts
isDrawingInScope(drawing, scope)
  = 工作区匹配
  && 标的匹配
  && Pane 匹配（可选）
  && isDrawingVisibleInPeriod(drawing.timeframeVisibility, scope.period)
```

- 渲染：`DrawingStore.getVisibleByPane(scope)` 先按作用域过滤，再按 `visible` 过滤并按 `zIndex` 排序。
- 命中：`DrawingInteractionController.getSelectableDrawings(scope)` 复用同一谓词，再叠加 `visible` 与 `isDrawingInteractive`（排除指标图元）。
- 查询：`ChartDrawingFacade.currentDrawings` 复用作用域谓词；文档增删改仍按 id，不按周期过滤。
- Agent `drawings_list` 以 `visibleInCurrentPeriod` 暴露当前周期结果，同时保留完整 `timeframeVisibility` 规则供回写。
- `frameProjection` 只做时间范围、锚点与几何判断，不重复标的、工作区或周期过滤。

## 写入

- 菜单提供四个选项：当前及以上 / 当前及以下 / 仅当前 / 所有（`useTimeframeVisibilityMenu.ts` 的 `OPTIONS`）。打开菜单时快照目标 ids 与当前周期，选择后经 `controller.applyDrawingSettings(ids, { timeframeVisibility })` 一次事务写入所有目标；参考周期只在应用时由捕获的当前周期生成。
- 勾选态由 `timeframeVisibilityItems` 仅按每个目标规则的 `mode` 计算（`mode` 缺省为 `all`），四项互斥；子菜单当前只展示规则模式，不展示参考周期。
- 写入后直接以 `applyDrawingSettings` 返回的快照更新界面/勾选状态，不维护第二份图元状态；批量字段可用性由通用设置 schema 校验。

## 选择与恢复

切换周期时清空选中集合（周期可见性是视图态，画面上不存在的图元不再参与工具栏与命令）。图元本身留在文档中，切回满足规则的周期即可重新看到并编辑；`locked`/`globalDrawingLock` 不改变周期可见性。

## 边界

- 规则参考周期是选择时的周期，不是渲染时的“当前”，避免 `above` / `below` 随视图漂移。
- 受限规则在任何有意义的当前周期下都包含参考周期本身，选择规则后当前画面不会立刻消失。
- 不存在“至少勾选一个周期”的校验，因为规则天然保证至少一个参考周期。
