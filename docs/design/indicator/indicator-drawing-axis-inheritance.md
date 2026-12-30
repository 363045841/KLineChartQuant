# 指标绘图继承所属指标的轴

本文规定指标派生绘图（PVP、SVP 等）与用户手绘图的轴归属解析、轴声明合并与范围收集边界；不覆盖轴配置持久化细节。

## 轴归属

`DrawingObject` 不保存逐图元轴绑定，也不注册独立轴；图元身份只标识绘图内容。渲染侧统一由 `geometry/impl/drawingAxis.ts` 的 `resolveDrawingRenderAxis(pane, drawing)` 解析坐标轴：

- `drawing.ownerId === undefined`（用户手绘图元）：使用所在 Pane 的主轴 `pane.primaryAxisId`（价格序列轴优先，否则按声明顺序第一条轴；窗格无主轴时抛出 `INVALID_STATE`）。
- `drawing.ownerId !== undefined`（指标输出图元）：通过 `pane.objectAxis(ownerId)` 查询所属指标实例绑定的轴；当前 Pane 未绑定该 owner 时抛出 `INVALID_STATE`（错误文案 `绘图 <id> 所属对象 <ownerId> 未绑定轴`），不得借用图元 ID、主轴或其他对象的轴，避免多轴场景使用错误坐标系。
- 指标实例的轴绑定来自 `ChartIndicatorManager.acceptPaneAxes` 发布的轴投影（`resolveObjectAxisMap`），与实例计划/图层挂载在同一提交内；图元不参与轴声明收集。

## 轴声明合并

`engine/chart/impl/projection.ts` 的 `collectChartAxisDeclarations` 从当前工作区模型生成轴声明：

- 每个 Pane 的行情序列（系统 candle 对象）、指标实例与仅有绘图的窗格共同参与声明。指标按量纲组聚合：主图定义使用 `price` 组，其他定义使用 `indicator:<indicatorId>` 组；轴身份为 `axis:<paneId>:<groupKey>`，实例 `hidden` 影响轴 `visible`，`scale.decimals/format` 来自定义。
- 完全没有对象轴声明但有图元（含会话 overlay）的独立窗格声明一条 `axis:<paneId>:drawing` 共享轴；同组对象合并为一条轴，保留首个对象的格式，组内任一对象可见即轴可见。
- `resolvePaneAxes` 按 Pane 与轴身份合并声明，禁止跨 Pane 重复轴身份或重复对象轴绑定；`primaryAxisOf` 选 price series 轴或第一条轴。`axisState.synchronize(workspaceId, axisIds)` 在投影提交时为当前声明补齐完整轴配置并移除已不存在的轴；轴声明是唯一创建/回收来源，删除指标实例后陈旧轴由下一轮投影回收，不维护独立的实例轴偏好表。
- 轴列、刻度与十字线使用同一份合并后的窗格轴配置。

## 范围与绘制

- `renderContextDrawingFrame` 的 `axisFor` 按 `resolveDrawingRenderAxis` 选择目标轴并构造对应的 `FrameCoordinates` 与 `isLogAxis`；非主轴图元每次按该轴创建坐标投影，绘制与命中共享同一 `DrawingFrame`。
- 价格范围收集（`ChartRenderer.collectPaneDrawingRanges`）同样先按解析轴分组：带 `ownerId` 的指标绘图并入所属指标轴，与同一轴上的其他对象共同求范围；用户手绘图只在 Pane 没有其它对象轴（`objectAxes` 为空集或无该轴对象）时参与自动价格范围，避免拖动用户图元牵动指标/行情价格窗口。
- 缺失 owner 绑定、缺失轴或 Pane 无主轴都是显式 `INVALID_STATE` 失败，不降级为默认轴或主轴。
