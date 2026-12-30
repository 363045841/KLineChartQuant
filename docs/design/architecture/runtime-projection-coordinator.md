# 运行时投影协调者

本文规定图表结构中 Pane、轴、轴配置与指标图层如何有序投影到运行时资源；不规定坐标计算或具体渲染实现。

## 唯一投影入口

- `Chart` 持有内部 `RuntimeProjectionCoordinator`（装配在 `engine/chart/impl/graph.ts`）；公共 Pane 与 Axis API 只承担业务命令和配置查询，不自行安装轴或重挂图层。
- 协调者启动时只建立一个 `effect()` 订阅：先 `synchronizeAxes()` 根据当前对象的轴声明补齐/回收当前工作区轴配置，再捕获快照并 `synchronize()`。快照 `captureChartProjection`（`engine/chart/impl/projection.ts`）是纯读取，包含：当前工作区 `panes`、带完整 `AxisConfig` 的有效 `axes`（按 Pane 分组，含 `objectIds` / `isPriceSeries` / 格式器）、指标资源输入（实例、颜色、定义注册表 revision）、`pricePaneId` 与布局 options。轴声明来自价格序列、指标实例和为仅承载绘图且无对象轴的 Pane 生成的共享绘图轴；`resolvePaneAxes` 校验 Pane 与对象身份唯一、轴不跨 Pane，合并对象到轴声明并使用第一条声明作为轴列顺序与格式来源。
- `synchronize(snapshot?)` 在 `batch()` 中按固定阶段提交，并在最后一个阶段请求完整绘制：
  1. Pane 或布局选项变化：`projectPanes` 把当前 Pane 规格单向投影到 `ChartPaneLayout`（重建/排序 DOM 与 PaneRenderer，按比例与最小高度排版）。
  2. 每个快照都执行 `projectAxes`：把轴声明与对象绑定写入 `Pane.setAxes`，并把最终声明交给 `ChartIndicatorManager.acceptPaneAxes`；空 Pane 得到空轴集，缺少声明直接抛错。
  3. `configureAxes`：按完整轴配置把百分比手动基准和刻度类型写入运行时轴资源。
  4. 指标资源变化（首次、实例、颜色或定义 revision 变化）或对象到轴的归属变化时执行 `projectLayers`：指标管理器重建计算计划、发布绑定、挂载/释放指标 Layer；纯比例、显隐或轴刻度/范围变更不拆装图层。
  5. `invalidateFrame` 解锁轴宽测量、使渲染帧缓存失效并清除过期 hover；记录已完成快照；请求 `UpdateLevel.All` 绘制。
- 提交成功后，`publishView` 把本帧提交的可见 Pane 几何（`PaneGeometry`，过滤高度为 0 的隐藏 Pane）与完整 `ChartAxisLayout` 写入 `PaneState.setGeometry`；渲染器测量出的轴宽经 `commitAxisWidths` 走同一 `publishView` 入口，Vue 控件不再自行计算轴带。几何坐标是相对绘图区的 CSS 像素，不进入持久化文档。

## 重入、绘制与失败语义

- 协调者运行期间的写入通知在阶段外送达；重入的 `synchronize()` 只把 `pending` 置位，该次运行结束后重新捕获快照继续提交，直到没有重入请求。`requestDraw` 在运行中只合并 `UpdateLevel`，成功提交后才交给帧调度；帧阶段的 Draw 继续按 `ChartRenderer` 的帧事务合并。
- 协调失败时不发布已完成快照、不发布 `publishView`、不派发挂起的绘制请求，并清空 `previous` 后继续向上抛错；禁止回退到默认轴或吞掉绑定错误。投影不是资源回滚事务：失败前已改动的运行时资源不视为已提交，下一次同步按首次投影完整重建。
- 帧准备不再自行安装轴或创建另一套投影入口。会话预览（绘图覆盖等）在帧上下文中由渲染帧读取，不需要独立状态信号进入协调者；`ResizeObserver` 的尺寸测量只更新视口并安排重排，`commitPendingLayout()` 在绘制帧内紧邻绘制执行，避免提前调整后备存储清空画布像素。
- `ChartIndicatorManager` 不订阅归属变化、不创建 Pane 轴、不自行安排跨模块事务；它只保留对定义注册表提交的订阅，用于丢弃被替换定义的结果并请求移除对应实例。范围、轴标签、图例与图层消费已安装的轴声明，不重新派生可能超前的绑定。
- 轴配置以 `axisId` 为键保存在工作区状态中，`synchronizeAxes` 为当前声明集合补齐完整初始配置并移除不再声明的轴（不按 Pane ID 清理）；默认轴配置只在创建时由 `createAxisConfig` 写入，运行时不读取旧图表设置派生轴默认值，也不为补默认值回写布局文档。

## 验证边界

投影契约由 `packages/core/src/engine/runtimeProjection/__tests__/runtimeProjectionCoordinator.test.ts` 与 `engine/__tests__/chart.*.test.ts` 覆盖：对象在 Pane 间迁移、源空 Pane 回收、轴配置与布局恢复、纯比例调整不拆装图层、轴宽提交与几何一致性；测试不保留旧投影入口或独立订阅路径。
