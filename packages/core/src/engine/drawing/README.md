# engine/drawing

绘图子系统：把「用户/Agent 声明的图元」解释为屏幕 primitives（绘制原语），并承载鼠标交互（落点、预览、拖拽、磁吸、框选、命中）。

## 目录结构

模块采用 `<子模块>/types.ts + <子模块>/impl/` 分层；`index.ts` 是唯一公开入口（纯 barrel），
`types.ts` 是模块级图元领域模型契约。渲染 primitive（`DrawingStyle`/`ScreenPoint`/`DrawingPrimitive`）
属于 foundation 的渲染契约，保留在 `foundation/plugin/types.ts`。

```
engine/drawing/
├── index.ts            # 唯一公开入口：重导出各子模块契约与实现
├── types.ts            # 图元领域模型契约（DrawingObject / DrawingKind / 锚点 / 标签 / 定义）
├── model/              # 持久化领域模型：types.ts + impl/（文档、命令、锚点、标签）
├── history/            # 图元事务历史：types.ts + impl/（增量快照、撤回、重做）
├── session/            # 会话 overlay 与选择：impl/
├── geometry/           # 坐标、帧投影、线表、填充、标签布局、回归、视口裁剪：types.ts + impl/
├── interaction/        # 落点收集、预览、拖拽、命中选择、工具表：types.ts + impl/
├── magnet/             # OHLC 磁吸：档位契约与吸附纯函数：types.ts + impl/
├── render/             # 投影器、图形定义注册表、绘制原语渲染、图形定义工厂、渲染插件：types.ts + impl/
└── __tests__/helpers/  # 跨子模块共享测试夹具
```

各子模块的模块级文档：[`model/README.md`](./model/README.md)、[`history/README.md`](./history/README.md)、[`session/README.md`](./session/README.md)、[`geometry/README.md`](./geometry/README.md)、[`interaction/README.md`](./interaction/README.md)、[`magnet/README.md`](./magnet/README.md)、[`render/README.md`](./render/README.md)。

## 分层与边界

| 层 | 载体 | 是否持久化 | 说明 |
|----|------|-----------|------|
| 业务 SSOT | `engine/state/drawingState.ts` 的 `drawings` / `selectedDrawingIds` | 是 | 已确认图元与选中的唯一真相，只经由 adapter 读写 |
| 文档层 | `model/impl/DrawingDocument.ts` | 是 | 图元 CRUD 的领域模型，用户 UI 与 Agent 共用同一入口 |
| 命令层 | `model/impl/DrawingCommands.ts` | 是 | 图元唯一写入口，统一提交状态并触发重绘副作用 |
| 历史层 | `history/impl/DrawingHistory.ts` | 否 | 每张图表一条图元事务历史；只记录已提交的变化 |
| 会话 overlay | `session/impl/DrawingSessionOverlay.ts` | 否 | 仅预览与拖拽覆盖，渲染时与 kernel 合并，不进 kernel |
| 交互会话 | `interaction/impl/interaction.ts` 的 `DrawingInteractionController` | 否 | 锚点收集、指针会话、磁吸档位等临时状态 |

约定：

- 已确认图元的写入必须走 `DrawingCommands` → `DrawingDocument` → adapter，禁止绕过命令层直写 kernel。
- `Chart` 拥有文档、命令与历史实例；Controller、Agent 和 facade 共享实例。外部权威替换重设基线，用户导入作为一条可撤回事务。撤回/重做原子恢复原模型与选中集合，不重新运行输入校验。
- `session/impl/DrawingSessionOverlay.ts` 只管预览/拖拽覆盖，绝不持有已确认图元列表。
- 磁吸仅作用于落点与预览路径；命中、框选、标签等只读路径不得开启磁吸，否则命中范围会随吸附漂移。
- 线段标签的锚点、对齐、基线与字号必须同源于 `geometry/impl/labelLayout.ts`，宿主输入框只镜像热点返回值，禁止各算一套。
- 每个 kind 一个 `DrawingType`：锚点输入/持久槽位、参数 codec、样式声明、几何、标签、手柄与拖拽约束都在类内声明；绘制、命中与手柄读同一份 `ShapeGeometry`。
- 图元几何由 `DrawingType.geometry` 产出 `ShapeGeometry`，再由 `shape/paint.ts` 转成 `DrawingPrimitive`；不得再维护按 kind 的线段表、填充表或命中分支。
- 填充是否参与命中由 `DrawingType.fillHit` 声明（body / background / background-drag），命中层唯一判定走 `resolveFillHit`；逐元素样式由几何元素声明，选中态不得统一改写描边。
- 锚点手柄由 `handles/impl/layout.ts` 统一产出，帧投影与命中共用；图形定义不再手工发锚点 primitive。
- 锚点拖拽的跨锚点约束用 `constrainAnchorDrag(index, anchors)`；`constrain(anchors)` 只处理没有把手身份的放置/整体约束。
- 共享坐标由槽位 `sharedWith` 声明，`shape/sharedAnchors.ts` 在物化、导入归一化、锚点拖拽与线段手柄四处统一同步；形状不得自行复制坐标。
- 锚点数少于持久槽位的图元（创建中预览或损坏数据）由 `shape/base.ts` 的 `resolveShapeGeometry` 统一画已落锚点折线；帧投影、命中与价格范围共用这个入口，形状的 `geometry` 只负责完整图形，不得再写部分几何分支。
- 子模块 `types.ts` 只放契约与依赖接口，不得依赖同子模块 `impl/`；模块外调用方只依赖 `index.ts`。

## 文件职责

| 文件 | 职责 |
|------|------|
| `index.ts` | 唯一公开入口：重导出模块契约、`DrawingStore`、`DrawingTypeRegistry`、形状注册表、绘制原语渲染器与交互控制器 |
| `types.ts` | 图元领域模型契约（`DrawingObject`、`DrawingKind`、锚点、标签、`DrawingGeometry` 等） |
| `model/types.ts` | 文档/命令的声明式输入 patch、样式键与依赖接口 |
| `model/impl/DrawingDocument.ts` | 绘图文档：图元 CRUD、校验与错误码，用户与 Agent 的统一契约 |
| `model/impl/DrawingCommands.ts` | 命令层：唯一写入路径，提交状态变更并触发 canvas 失效 |
| `history/impl/DrawingHistory.ts` | 对已提交变更记录前后快照与 ID 顺序；撤回、重做和外部同步失效 |
| `model/impl/materializeAnchors.ts` | 锚点数量与持久化锚点物化，规则来自形状类 |
| `model/impl/drawingToolbar.ts` | 工具栏一级大类 → section 布局；section 由 `DrawingType.group` 声明，工具顺序沿用注册表 |
| `model/impl/drawingLabels.ts` | 标签键契约与归一化 |
| `model/impl/drawingAccess.ts` | 锁定判断与锚点一致性比较 |
| `session/impl/DrawingSessionOverlay.ts` | 会话 overlay：预览图元与拖拽覆盖的存取 |
| `session/impl/DrawingSelection.ts` | 选中集合的纯函数操作（清空、Ctrl 多选切换） |
| `interaction/impl/interaction.ts` | `DrawingInteractionController`：组合 AnchorCollector/PreviewRenderer/HitTester/DragHandler，处理工具切换、指针会话、选中与磁吸 |
| `interaction/impl/AnchorCollector.ts` | 多锚点工具的分步锚点累积（单锚点工具首次点击即创建） |
| `interaction/impl/PreviewRenderer.ts` | 依据已落锚点与当前指针构造同 kind 预览；锚点未齐时由 registry 统一画折线 |
| `interaction/impl/HitTester.ts` | 通用命中：手柄、线段、填充、轮廓与文字；没有按 kind 的分支，几何来自 `DrawingType` |
| `interaction/impl/DragHandler.ts` | 拖拽会话：单锚点、线段中点手柄与整体平移，约束来自形状类 |
| `interaction/impl/dragPolicy.ts` | 拖拽跟随与线中点手柄查询：委托给形状类 |
| `interaction/impl/selectionMarquee.ts` | 框选会话几何与临时绘制原语投影 |
| `interaction/impl/toolConfig.ts` | 工具 ID 收窄（`isDrawingToolId`）；工具即图元种类 |
| `magnet/impl/magnetSnapper.ts` | OHLC 磁吸纯函数 `snapPointerToOhlc` 与档位（weak=高/低，strong=OHLC 极值） |
| `geometry/impl/coordinateUtils.ts` | 锚点逻辑坐标（时间戳 + 价格）↔ 屏幕坐标换算、`resolveDrawingPointer`、点线距离几何 |
| `geometry/impl/frameProjection.ts` | 将当前 Pane 的图元投影为帧数据（`ResolvedDrawingObject` + 绘制原语 + 锚点手柄） |
| `geometry/impl/outline.ts` | 圆、椭圆、圆弧、四分之一椭圆、贝塞尔与旋转矩形的屏幕轮廓采样 |
| `geometry/impl/segmentIntersection.ts` | 两条线段的交点；头肩颈线裁剪使用 |
| `geometry/impl/labelLayout.ts` | 线段标签绘制与热点共用的布局：语义位置 + 上侧法线偏移 + 可读旋转角 + 绘制基线 |
| `geometry/impl/linearRegression.ts` | 回归通道使用的线性回归 |
| `geometry/impl/lineClipping.ts` | 线段视口裁剪（Cohen–Sutherland）与延长线求交 |
| `render/impl/DrawingStore.ts` | 绘图投影器：kernel 业务 SSOT ⊕ 会话 overlay，供渲染插件读取 |
| `render/impl/primitiveRendererSet.ts` | `createDefaultPrimitiveRendererSet`：把绘制原语画到 canvas |
| `shape/registry.ts` | 内置形状清单与注册表（kind → `DrawingType`，计算几何与范围） |
| `shape/sharedAnchors.ts` | `sharedWith` 的 time/price 共享坐标同步；物化、导入归一化与拖拽共用的唯一实现 |
| `shape/levels.ts` | 江恩/Fib 共用的档位 codec 与旧 number[] 迁移 |
| `shape/levelGeometry.ts` | 档位价格插值、屏幕 Y 投影与锚点 x 范围的唯一实现 |
| `shape/lines.ts` / `channels.ts` / `annotations.ts` / `outlines.ts` | 线条、通道、标注与轮廓族形状 |
| `shape/fib.ts` | 斐波那契回撤、二点扩展与趋势扩展 |
| `shape/measure.ts` / `position.ts` | 测量框与多空计划 |
| `shape/gann.ts` / `patterns.ts` | 江恩族与形态/艾略特/谐波形状 |
| `shape/paint.ts` | `ShapeGeometry` → 公共 primitive 的唯一适配器 |
| `render/impl/plugin.ts` | 渲染插件：把帧投影产出的绘制原语绘制到 Pane |

## 数据流

```
落点        resolveDrawingPointer ──▶ AnchorCollector ──▶ PreviewRenderer ──▶ DrawingSessionOverlay(overlay)
确认        DrawingInteractionController ──▶ DrawingCommands ──▶ DrawingDocument ──▶ kernel.drawingState
渲染        kernel ⊕ overlay ──▶ DrawingStore ──▶ frameProjection ──▶ plugin(绘制原语渲染)
交互        指针事件 ──▶ HitTester / selectionMarquee / DragHandler ──▶ DrawingCommands
```

## 测试与设计文档

- 单测位于各子模块 `__tests__/`，跨子模块共享夹具见 `__tests__/helpers/drawingTestKit.ts`，用例只声明差异。
- 目录与契约分层决策见 `docs/design/conventions/module-layout-convention.md`；交互与模型设计见 `docs/design/drawing/*.md`（选择与框选、命令边界、锚点、附属文本与标签、会话层、复制、适配器端口、工具扩展、全局锁定等）。
