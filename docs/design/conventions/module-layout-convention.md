# 语义化模块布局：types.ts + impl/

本文规定跨领域功能模块的目录、契约归属与依赖方向，覆盖 `data/`、`engine/drawing/` 与错误码；模块内具体实现清单以源码为准。

## 通用约定

- 有独立职责的功能模块采用 `<module>/types.ts`（对外契约、数据类型、依赖接口）+ `<module>/impl/`（实现）的布局，模块自身测试放在 `<module>/__tests__/`；`types.ts` 不依赖同模块 `impl/`。模块对外需要稳定出口时提供只做重导出的 `index.ts` barrel。
- 调用方优先依赖契约：只需要类型/接口的模块依赖 `types.ts`；需要实现的对象依赖 `index.ts`；模块内部实现文件之间使用 `impl/` 兄弟相对路径。无 barrel 的模块（如 `viewport/`）按 `viewport/<file>.js` 依赖同名契约与实现。
- 只有已有发布子路径约束时保留稳定 key；内部目录搬移时 `package.json` 的 `exports` key 保持不变、target 指向新源码位置，不制造第二份兼容实现。

## data 层

`packages/core/src/data/` 按领域分为 `buffer/`、`connector/`、`footprint/`、`management/`、`provider/`、`service/`、`stream/`，每个领域有 `types.ts`（多数配 `index.ts` barrel）与 `impl/` 实现；`data/index.ts` 为顶层聚合出口。

```text
data/
├── buffer/       # 序列数据、分页/缓存与视图投影
├── connector/    # Connector 控制面配置协议
├── footprint/    # 足迹桶与区间模型
├── management/   # MarketDataContext 配置、健康检查与连接管理
├── provider/     # 领域数据源契约、注册表与 Router（impl/、impl/sources/）
│   └── protocol/ # wire schema 契约（types.ts / index.ts / impl/）
├── service/      # MarketDataService 取数与序列租约
└── stream/       # 实时流传输与注册
```

- 领域模型与注册表/Router 契约放在 `provider/types.ts`，`provider/impl/` 的实现只读取契约；协议 wire 类型与 `httpTransport` / `provider` 实现分属 `provider/protocol/types.ts` 与 `provider/protocol/impl/`。
- 公开子路径：`@363045841yyt/klinechart-core/market-data` 指向 `dist/data/provider/index.js`；`.../market-data/sources` 及 `.../sources/*` 指向 `dist/data/provider/impl/sources/`，外部导入 key 保持不变。`sources/` 位于 `impl/` 下，稳定契约是包级子路径 key 而非源码目录名。
- data 层领域错误通过 `errors.ts` 的具名常量（如 `ERROR_CODES`、`MARKET_QUERY_ERROR_CODES`、`GENERIC_ERROR_CODES`）引用；数据源流转错误码集合定义在 `provider/protocol/types.ts`，展示提示表在 `errors-help.ts`，不重复成第二份码表。

## 绘图模块

`packages/core/src/engine/drawing/` 领域模型与契约收口在 `engine/drawing/types.ts`，实现按职责分成多个子模块，每个子模块以 `<sub>/types.ts` + `<sub>/impl/` 组织（部分子模块提供局部 `index.ts`）：

| 子模块 | 职责 |
|--------|------|
| `model` | 持久化领域模型：`DrawingDocument` 文档 CRUD、`DrawingCommands` 命令层、锚点物化、标签归一化、设置读取/写入 |
| `shape` | 图元种类定义、样式字段目录 `DRAWING_STYLE_FIELDS`、参数 codec、图元设置 schema 与预设 |
| `history` | `DrawingHistory` 撤销/重做与单次事务回滚（前后差异快照） |
| `session` | 会话 overlay 与选择集合（预览/拖拽覆盖，不进 kernel） |
| `geometry` | 坐标换算、帧投影、线表、填充、标签布局、回归、视口裁剪与绘图借轴解析 |
| `interaction` | 落点收集、预览、拖拽、命中选择、工具表 |
| `magnet` | OHLC 磁吸档位契约与吸附纯函数（`geometry` 与 `interaction` 共用） |
| `render` | `DrawingStore` 投影器、`DrawingTypeRegistry`、绘制原语渲染器、图形定义工厂与渲染插件 |
| `data` | 数据型图元的序列读取与回放投影 |
| `handles` | 选中图元手柄命中与几何 |
| `template` | 绘图模板契约、persistable 字段映射与 IndexedDB 模板仓库 |

- `engine/drawing/index.ts` 是唯一公开 barrel，只做重导出；模块外调用方（controllers、features/agent、engine/chart/facade、engine/state、engine/frame、Vue 适配层）从该 barrel 或 `engine/drawing/types.ts` 依赖，不指向内部实现文件。Vue 的绘图类型从 `@363045841yyt/klinechart-core/controllers` 门面获取，`plugin` 子路径只保留 foundation 渲染原语。
- 绘图工具 ID 与图元种类同源：`DrawingToolId = DrawingKind | 'cursor' | 'box-select'` 只在 `interaction/types.ts` 声明；`cursor` / `box-select` 是交互模式不是图元种类，由 `CURSOR_DRAWING_TOOL_ID` / `BOX_SELECT_DRAWING_TOOL_ID` 常量表示，`isDrawingToolId` 做类型收窄；工具词表不再有 `DrawingTool`、`getDrawingKind` 或 `getAnchorCountForTool` 等并行定义，新增一种图元只改 `DrawingKind` 联合与种类声明。
- 磁吸档位 `MagnetMode`（off/weak/strong）由 `magnet/types.ts` 派生，与工具 ID 无关；Vue 侧 `RANGE_SELECT_UI_TOOL_ID` 只是 UI 模式 id，不写入 kernel 的 `DrawingToolId`。
- 公开子路径 `@363045841yyt/klinechart-core/engine/drawing` 指向 `dist/engine/drawing/index.js`；`DrawingObject` / `DrawingKind` 等领域契约从 drawing 模块导出，基础屏幕原语（`DrawingPrimitive`、`RenderContext` 等）留在 `foundation/plugin/types.ts`，由 foundation 供 engine 反向消费而不让 foundation 依赖 engine。

## 错误码

- `packages/core/src/errors.ts` 的 `KLineChartErrorCode` 是公共码表，只允许追加具名错误码，不删除、不改写已发布值；`KLineChartError(code, message, { cause?, details? })` 是领域/运行时预期失败的统一类型。
- 码表按领域分组提供具名常量对象（如 `ERROR_CODES`、`GENERIC_ERROR_CODES`、`PERSISTENCE_ERROR_CODES`、`CONTROLLER_ERROR_CODES`、`DRAWING_ERROR_CODES`、`SCALE_ERROR_CODES`、`ALERT_ERROR_CODES` 等），业务代码引用常量而非散落字符串；常量用 `as const satisfies` 保留字面量类型，使 `isKLineChartError(error, code)` / `error.code === CONST` 可做类型收窄。
- 例外：wire 协议中的拒绝码集合是 `provider/protocol/types.ts` 的定义本身；`errors-help.ts` 的 `HINTS` 是码到恢复提示的映射；`MarketDataErrorCode` 是 data 层路由流转词汇，不是 `KLineChartError` 码。
- 持久化、渲染、交互与领域命令对非法入参/状态直接抛出对应错误；调用方在各自操作边界处理或上报，不在底层用默认值或静默分支掩盖非法状态。

## 边界与门禁

- 模块移动与契约归位不改变行为、函数签名或公开导出名；内部增减字段或移动文件时，调用方、测试和文档同步更新。
- 类型契约是门禁：`pnpm type-check` 逐个检查 `tsconfig.app.json` / `tsconfig.node.json` / `tsconfig.vitest.json`；测试替身必须实现完整契约，不得用 `as any` / `@ts-nocheck` 绕过。
