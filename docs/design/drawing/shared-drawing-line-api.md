# 公共绘图对象与 line API

本文规定 plot-contracts 中公共 `DrawingObject` 与脚本 `line` API 的模型、坐标、生命周期和限额；不覆盖用户绘图的交互策略与文档历史（见绘图交互、文档与选择文档）。

## 唯一对象模型与 API

- `DrawingObject`、锚点、样式、标签与 `DrawingText` 只在 `@363045841yyt/klinechart-plot-contracts` 中定义一次；core 与 script 共用同一种图形模型，不建立脚本专用渲染模型。
- `createDrawingObjectApi(store)` 是对象读写的公共实现：`get / create / createMany / update / updateMany / delete / deleteMany / clone / replaceAll`。仓库端口 `DrawingObjectStore` 仅提供 `list / replace / append / nextId / epoch`，对象状态只存在于传入仓库。
- 用户手绘的 `DrawingDocument` 直接绑定 `createDrawingObjectApi`，由 `DrawingStateModule` 的 `commitDocument` 原子提交并管理选择/历史；脚本对象 API 通过 `createOwnedDrawingApi` 按 `kind + ownerId` 维护引用表和限额，写入、超限回收合并为一次 `append`。
- `createDrawingLineApi(store, context)` 只负责 Pine 风格参数与公共对象操作之间的映射：`line.new` 支持两点 `chart.point`、四坐标与选项对象重载；`chart.point` 是值对象。锚点、样式、标签、参数在入口复制后提交，冻结快照不反向冻结调用方输入。
- 公共对象层不感知选择、锁定、撤销或交互；`DrawingDocument`、`ChartIndicatorManager` 与脚本运行时各自由上层提供仓库、历史或 VM 状态容器。脚本 VM 与宿主文档使用同一份生成 API 源码，不复制逻辑。
- line 对象显式保存 `xloc`，坐标解释按 `xloc` 语义分派，不按指标或用户归属分派；`ownerId` 只决定生命周期归属与交互权限。

## 坐标语义

- `xloc.bar_index` 保留为当前指标本次运行数据的 `logicalIndex`（`barIndex`）；`xloc.bar_time` 使用绝对毫秒时间。用户手绘锚点使用绝对时间并在帧投影按当前周期最近槽位解析；`bar_index` 不参与跨周期重定位。
- `drawingAnchor` 在 API 边界校验坐标：`bar_index` 必须是安全整数且位于 `[0, barCount - 1 + DRAWING_FUTURE_BARS]`，`DRAWING_FUTURE_BARS = 500`；越界抛 `RangeError` 并提示改用 `xloc.barTime`。`xloc.barTime` 接受有限数字时间；`NaN` 坐标保留对象身份但在投影时跳过。
- `RenderDataContext.coordinates` 携带本帧唯一 `FrameCoordinates`；所有消费方从它取时间、槽位与像素。真实行情之间按真实时间节点插值，数据两端按常规槽距外推，未知未来与历史留白都有稳定坐标，不依赖交易日历。
- `createDrawingLineApi` 的 `getPrice(id, x)` 只支持 `xloc.barIndex`，按线段所在无限直线求值（与 `extend` 无关）；垂直线或已删除对象返回 `NaN`；`xloc` 非 `barIndex` 时抛 `TypeError`。

## 生命周期与交互

- 指标输出的图形保存在计算结果中；帧投影按实例绑定 `ownerId = instanceId`、`paneId` 和 `workspaceId`，再进入 `DrawingStore` 与公共图形定义/渲染链路。指标卸载后不再提供这些对象，不需要第二份状态。
- 指标隐藏由 `ChartIndicatorManager.getRenderStatesSnapshot()` 在输出边界按 `instanceId` 统一处理：快照与状态读取器只提供未隐藏且周期可见的实例输出；Plot、drawing 与价格范围共用这份可见输出。隐藏保留内部计算结果，恢复显示复用原结果；可见快照按实例状态与计算投影引用缓存，隐藏或周期可见性变化使绘图帧版本失效并清除旧画面。
- `ownerId` 存在时图元不参与选择、锚点编辑、拖拽、框选和标签编辑；用户文档、持久化与撤销只管理用户对象，指标重算不写入用户历史。图元自身 `locked` 与全局绘图锁只约束用户交互。

## 颜色与默认值

颜色由创建入口决定一次：脚本 `line.new` 使用传入 `color` 或 `context.defaultColor`（默认色由定义入口提供，常用 `Color.Blue`），手绘工具从形状 `styleSpec().defaults()` 取完整样式，Plot 在 `PlotCollector` 补齐默认色。`DrawingStyle.stroke` 是必需字段；`DrawingObjectInput`、`CreateDrawingInput` 与绘制 primitive 必须携带完整样式，公共对象服务、文档模型、帧投影和 renderer 直接读取，不保留第二套默认色回退。`fill` / `textColor` 可显式覆盖，缺省时按模型语义跟随 `stroke`；主题颜色解析在帧投影边界统一完成。

## 执行与限额

- `line.all` 按创建顺序提供只读引用快照，引用与创建返回对象相等；默认保留 50 条，可由脚本 `maxLinesCount` 配置到 2000（`drawingCount` 校验 1..2000）。超过限额时回收最旧对象；重复删除无操作；已删除对象的数值读取返回 `NaN`，颜色/线型/延伸返回 `null`。
- 每次计算由独立执行会话驱动：重置或没有可用检查点时从第一根 K 线整段重放；同一 JSON 追加且存在检查点时回滚到检查点重算尾根。脚本对象引用只在本次运行内有效，VM 状态不跨运行共享。
- 线延伸和箭头由公共绘制层处理；两个端点相同不生成几何；na 坐标保留对象 ID，投影跳过。
