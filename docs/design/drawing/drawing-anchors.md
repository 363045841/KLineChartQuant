# 绘图锚点与跨周期坐标

本文规定绘图锚点领域模型、帧内坐标投影、组合图元物化、拖拽策略与交易日解析；不覆盖各形状的几何语义。

## 持久化与投影

同一标的跨周期共用一份正式绘图文档。Kernel 的 `drawingState` 是正式图元唯一可写状态，布局文档是唯一持久化载体；周期只参与定位投影，不分键存副本。

用户锚点按坐标轴形成可判别联合 `PersistedDrawingAnchor`：

| `type` | `time` | `price` | 使用者 |
| --- | --- | --- | --- |
| `point`（缺省） | 需要 | 需要 | 多锚点图元、单标签、趋势线等 |
| `horizontal` | 无 | 需要 | `horizontal-line`、`horizontal-ray` 等价格单轴图元 |
| `vertical` | 需要 | 无 | `vertical-line` 等时间单轴图元 |

- 用户文档保存绝对时间（毫秒数字或可解析数字字符串）及 Pane 价格；未来槽位同样是绝对时间，不保存“相对末根偏移”或“未来”标记；当前逻辑索引和像素坐标都是派生量，不写回用户文档。脚本 `xloc.bar_time` 使用绝对时间 `time`，`xloc.bar_index` 使用本次运行数据的 `logicalIndex`（两者可出现在同一持久锚点类型上，`drawingFrame` 优先按 `logicalIndex` 解析）。
- 图元身份只有 `id`；用户归属只有 `symbolKey`（来自行情领域稳定标的身份，不含周期）；`paneId` 只是价格坐标系显示位置，不参与身份和列表过滤；`workspaceId` 为 `kline | timeshare`，缺失旧快照按 `kline` 解释。
- 视图/逻辑作用域由 `DrawingScope`（workspaceId、symbolKey、period、paneId 可选）承载，`isDrawingInScope` 统一过滤工作区、标的、Pane 与周期可见性。切换标的不替换或丢弃其他标的图元；清除只作用于当前标的。导入/恢复时 `bindDrawingSymbol` 仅给缺少归属的用户图元绑定当前标的，已归属对象与指标对象保留原身份。未绑定标的的用户图元不出现在任何具体标的下；指标图元由 `paneId/workspaceId/ownerId` 由宿主上下文投影。
- 图元 `paneId` 在目标周期不存在时本帧不绘制，但不删除、不改绑其他 Pane。多锚点绘制锁定首锚点 Pane，避免跨 Pane 生成不一致价格坐标。

### 帧内投影

- 每个 Pane 的帧上下文构造一个 `FrameCoordinates` 并写入 `RenderContext.coordinates`；时间、槽位与像素来自同一帧快照，价格部分绑定解析出的渲染轴。渲染、命中、拖动、复制、磁吸与时间轴消费同一实例；调用方通过 `DrawingViewportPort.getCoordinates(paneId, axisId?)` 与 `getDrawingFrame(paneId)` 每次现取，不跨帧缓存。
- 新建图元与拖动单个锚点时，先用 `xToSlot` 吸附当前周期最近槽位，再以 `slotToTime` 写出该槽位的绝对时间；跨周期显示用 `timeToSlot` 同样吸附到目标周期最近槽位。切换周期不回写目标槽位时间，周期往返不累积误差。
- `timeToLogical` / `logicalToTime` 是双向连续时间轴能力：真实行情之间二分并线性插值；脚本 `xloc.bar_time` 使用该连续语义（如成交量分布柱宽）；`xloc.bar_index` 保留脚本当前执行索引，不参与跨周期重定位。
- 数据两端不依赖交易日历，按常规槽距外推：常规槽距取相邻时间差中出现次数最多的正值（休市/节假日只产生更大间隔；并列取较小值）；超出首根/末根的时间按它线性延展，`slotToTime` 对任意整数槽位给出时间。真实行情覆盖该时间后同一 `time` 自动落到真实槽位，文档无需迁移。只有序列不足两根无法确定槽距时，数据区间之外无坐标（返回 `null`）。
- 历史数据 prepend 后原绝对时间自然映射到新逻辑索引；`kLineCenters` 与当前帧网格是横轴唯一来源；价格换算服从轴的实际类型（线性/对数/百分比）。可见区间外的已解析几何由画布裁剪；只读命中使用实际 Pane 局部位置；整体平移保留未移动的时间或价格分量，避免像素反算改写原始值。
- 轴装饰：X 轴标签注册 `timestamp` 与当前帧派生逻辑槽位（世界 X 实时换算），Y 轴标签注册 `price` 与世界 Y；轴标签不保存或消费 `dataIndex`。日线以下时间文本包含时分，与十字线共用 `formatDrawingTime`。
- 轴归属：指标输出绘图通过 `ownerId` 继承所属对象轴（`resolveDrawingRenderAxis` → `pane.objectAxis(ownerId)`）；用户绘图取所在 Pane 的主轴 `primaryAxisId`；owner 未绑定轴或窗格无主轴时抛 `INVALID_STATE`。详见 [指标绘图轴继承](../indicator/indicator-drawing-axis-inheritance.md)。

## 组合图元锚点物化

组合图元（`parallel-channel`、`flat-line`、`disjoint-channel`、`rectangle`、`position`）在创建时把派生点一次性物化为持久化锚点，之后只持久化坐标；渲染、命中、拖拽只读 `anchors`。共享坐标由槽位 `sharedWith` 声明，非共享跟随由 `dragFollowers` 声明，均不进入持久化模型。

- 输入锚点数取 `anchorSpec().inputs.length`，持久槽位数取 `anchorSpec().slots.length`；`getDrawingInputAnchorCount(kind)` 是用户输入数目。
- `materializeDrawingAnchors(kind, anchors, createAnchorId)` 调用形状 `materialize` 后统一 `syncSharedAnchors`；未知 kind 或数量不符原样返回，交由文档层校验报错。
  - `parallel-channel`：输入为基线首两点（first、second）与第三点偏移；持久四点为 baseStart/baseEnd + oppositeStart（时间共享 baseStart，价格 = `third.price − (second.price − first.price)`）、oppositeEnd（时间共享 baseEnd，价格 = `third.price`）；第三条输入的时间不参与派生。对边两端时间由 `sharedWith` 与基线共享，价格偏移由 `dragFollowers` 在拖拽时维持。
  - `flat-line`：输入首两点 + 第三点价格；持久四点为斜边两点 baseStart/baseEnd、水平边 flatStart（时间共享 baseStart、价格 = 第三点价格）、flatEnd（时间共享 baseEnd、价格共享 flatStart）。拖拽时共享时间与共享价格均由 `sharedWith` 同步，无额外 `dragFollowers`。
  - `disjoint-channel`：输入首两点 + 第三点价格；持久四点为 baseStart/baseEnd、oppositeEnd（时间共享 baseEnd、价格 = 第三点价格）、oppositeStart（时间共享 baseStart、价格 = `third.price + (second.price − first.price)`）。对边端点时间共享，价格反向镜像由 `dragFollowers` 维持。
  - `rectangle`：两个对角输入物化为顺时针四角（左上、右上、右下、左下）；时间取较小/较大者，价格取较大/较小者，输入顺序不影响结果；四角通过 `sharedWith` 共享行列坐标。脚本 `box.new` 创建时同样直接产出四角，模型中不存在“两锚点矩形”。
  - `position`：输入 `entry` / `target`，物化为 `entry`、`stop`、`target`；`stop` 的时间共享 `target`，价格按 1:2 派生。
- 导入旧 3 锚点通道与旧 2 锚点矩形时，同一物化与共享同步在 `normalizeImportedDrawing` / `replaceDrawings` 边界补齐；运行时不再保留旧锚点数量分支。

### 命中与手柄

- 每个 `DrawingType` 直接读持久化锚点并声明几何、填充与线表；帧投影不再按 kind 推导线段。`rectangle` 四边由 `RectangleType.geometry` 产出，`extend` 只延长上下边、不封口竖边；`regression-channel` 用 `computedAnchors` 与 `geometry.handles` 暴露拟合端点，锚点只框时间范围，自动价格范围取 `mid ± 2σ`。`parallel-channel` 额外在中点连线绘制纯装饰虚线中线，不参与命中与拖拽。
- 命中目标为 `anchor(index)`、`line-handle(lineIndex)`、`all`；锚点命中覆盖全部持久锚点，线段/填充/轮廓/文字属于主体。命中优先级与填充/文字策略见 [填充命中面](./drawing-hit-surfaces.md)。
- 中点手柄是派生量：位置取 `lineHandles()` 声明锚点对的中点，每次投影现算；`handle` 轴 `price` 上下平移整线（`ns-resize`）、`time` 左右平移（`ew-resize`）、`null` 不出手柄。命中、绘制、拖动共用 `resolveLineHandle(kind, lineIndex)`；`DragHandler` 只按轴换算增量，不理解 kind；手柄只在图元选中时出现并参与命中。拟合出的几何（如回归上下轨）没有可写持久锚点，不生成中点手柄，宽度由参数修改。

### 拖拽策略

- **坐标共享**：`syncSharedAnchors` 是共享坐标唯一同步器，在物化、导入归一化、设置锚点 patch、拖拽/手柄边界调用；从属槽位拖拽时把被拖值反写源槽位（`writerIndex` 优先规则），形状自身不复制坐标。
- **非共享跟随**：`dragFollowers(index)` / `resolveAnchorFollowers` 声明非坐标共享的位移耦合：
  - `parallel-channel`：拖任一端点时，另一条线同角色端点按 `{ time: 0, price: 1 }` 跟随，其余点固定，保持两条线向量相同（时间轴另由 `sharedWith` 同步）。
  - `disjoint-channel`：对边镜像点按 `{ time: 0, price: -1 }` 跟随（时间已由 `sharedWith` 同步），保持两线关于基线镜像。
  - `flat-line`、`rectangle`：由 `sharedWith` 完整表达行列/水平关系，不声明 `dragFollowers`。
  - `position`：`constrainAnchorDrag` 保持 stop/target 位于 entry 两侧（拖 target 镜像 stop；拖 stop 或 entry 镜像 target）。
  - `regression-channel`：不跨锚点跟随；两个槽位仅时间自由（`free: 'x'`），受数据右边界约束（见 [拖拽右边界](./regression-channel-drag-boundary.md)）。
- `DragHandler` 不认识 kind：锚点目标按 `resolveAnchorFollowers` 组成移动组并按 `follow` 加权，整体目标对参与图元施加同一屏幕位移。

## 交易日解析

**时间只有一种写法，交易日只有一种来源。**

- 领域模型只保存绝对时间戳（脚本允许 `logicalIndex`）；`DrawingAnchorCommandInput` 不接受 `tradingDate`。交易日由 bar 时间戳在该序列时区下的日期派生，`KLineData` 没有按日缓存字段。
- 日期到时间戳换算只在命令入口做一次：Agent 的 `parseDrawingAnchorTime` 与脚本 API 入口；`DrawingDocument` 只接收有限数字时间戳，不吸收日期简写。
- 完整时间使用带偏移量的 RFC 3339；只有日线及以上允许 `YYYY-MM-DD` 日期简写，日内周期直接拒绝日期简写。日期简写解析到已加载数据中该日第一根 bar（不要求 bar 已排序）；不依赖全量交易日历。
- 解析失败分三类：早于已加载最早或晚于最晚（范围外）；范围内但没有 bar（非交易日/停牌，需换有 bar 的日期）；没有任何已加载 K 线（数据缺失，`CHART_AGENT_ERROR_CODES.NO_DATA`，先加载行情）。前两类在 Agent 入口以 `ToolInputValidationError` 给出可自纠说明，不吸附到邻近日期。
- 公共错误码 `DRAWING_ANCHOR_DATE_OUT_OF_RANGE`、`DRAWING_ANCHOR_DATE_NOT_TRADING`、`DRAWING_ANCHOR_DATE_UNAVAILABLE` 与 `DRAWING_ANCHOR_NOT_FOUND` 按 append-only 保留，但当前时间戳创建路径均不再产生；日期解析失败改由命令入口的输入校验表达。
- 有限时间戳可直接作为文档事实保存，不要求精确命中当前周期 K 线；数据区间之外由常规槽距外推。视图未就绪时公共坐标接口返回空值，调用方显式处理。
