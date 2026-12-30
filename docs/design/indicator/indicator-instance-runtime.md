# 指标实例的单向运行时投影

本文规定指标实例从 Kernel 配置到计算、轴与 Scene 图层的运行时投影边界；不覆盖计算结果调度（见 [指标执行与资源生命周期](./independent-execution.md)）。

## 单一投影链路

- 公开实例命令（`PaneManager.instances` / `ChartIndicatorFacade` / Controller / Agent）在同一事务中写入指标实例与窗格配置：`PaneManager` 在一个 `batch()` 内更新 `indicator` 与 `pane` 子状态。Kernel 是实例身份、归属、顺序、参数、显隐与周期可见性的唯一事实来源。
- `RuntimeProjectionCoordinator` 捕获一次运行输入（`instances`、`colors`、`definitionRevision` 等）并调用 `ChartIndicatorManager.projectIndicators(inputs)`：
  1. `createPlan` 逐实例取注册表 metadata（未注册定义跳过），仅对声明 `runtime` 的定义用 `createIndicatorCalculationRequest` 构造请求；`IndicatorMetadata.presentation` 生成展示配置；渲染型定义没有请求。
  2. `applyPlan` 将请求集合提交给计算中枢客户端（`setPlan`）。
  3. 清点并释放上一次运行时拥有的全部图层资源（`layerResources` 仅记录 Layer ID，用于释放）。
  4. 逐实例 `resolveIndicatorRendering` → `createIndicatorLayer`：创建带 `instanceId`、`axisId`、`paneId`、`layerId` 与对象描述符的 Layer；设置 `visible = !hidden`、`z += ordinal` 并挂载。
  5. 重新生成渲染投影并请求重绘。
- 运行时不保存“上次实例投影 / 参数序列化键 / 已应用归属”等中间镜像；配置变化总是重新应用完整配置，是否计算由计算中枢按请求键与数据版本决定。帧几何与计算缓存只服务其计算/绘制用途，不决定实例位置。
- 所有窗格（主图/副图）使用同一实例生命周期链路；不存在独立的主图指标管理器或 `mainPane` 挂载门槛。专用指标只需在图表入口提供带 `rendererFactory` 的可渲染定义或声明 `plots`，由 `resolveIndicatorRendering` 统一处理（无渲染绑定时显式报错）；禁止把渲染型专用定义只产出计算结果与图例而漏掉 Layer。

## 定义装配主线

业务定义只有一条主线：脚本 `defineIndicator` → 中立 `IndicatorDefinition` → `createPlotIndicatorDefinition` 适配为 `IndicatorMetadata`（含 `plots`、`runtime.defaultInputs/inputDefs/createCompute/compute`、`category/defaultPaneId/getRendererName/dataViews`）→ 定义对象交给 `DefinitionRegistry.register` → PaneManager 创建实例。Core 不提供指标装饰器、定义类或装饰器扫描生成器；注册表直接接收 `IndicatorMetadata` 对象；渲染绑定（`rendererFactory` / `getTitleInfo`）属于图表侧能力而非计算注册契约。

## 系统绘制与指标边界

- 主行情、最新价线、价格标签、极值标记、分时均价等系统绘制由图表/视图持有，直接注册为 Scene Layer；`CHART_VIEW_DEFINITIONS.systemLayers` 声明视图需要的系统图层。系统图层跨视图保持资源身份，可见性由 Kernel 的活动渲染器投影决定。
- 系统绘制不是指标：不创建 `mode:*` 指标实例，不携带实例来源字段，不参与指标目录、计算、实例移动、模板或标题投影。系统与指标只共用底层 Scene / Layer，不共用业务定义模型。
- 指标输出绘图通过 `ownerId = instanceId` 进入公共 DrawingStore/Scene，但仍归指标实例生命周期所有，不进入用户文档与历史。

## 轴与布局

- 窗格布局消费 `PaneState` 配置并管理画布资源；轴声明由 `captureChartProjection` 按当前 Panes 与实例计算，轴投影必须在目标窗格创建后安装（`PaneManager`/`RuntimeProjectionCoordinator` 先确保 Pane 存在再发布 `axes` 并 `acceptPaneAxes`）。
- 轴身份按 `axis:<paneId>:<groupKey>` 生成：主图位置指标绑定 `price` 轴组，副图指标按 `indicator:<indicatorId>` 组（同定义同 Pane 实例共用），无对象轴的纯绘图 Pane 提供 `drawing` 共享轴；`resolvePaneAxes` 只合并同 Pane 同轴声明的可见性与对象列表，不允许同一轴 ID 跨 Pane。
- 多轴宽度在同一窗格内相加；图表右侧预留宽度取各窗格轴列总宽的最大值，而不是所有窗格轴宽之和。各窗格自动/对数快捷入口绑定第一条主轴，Core 发布主轴列测量宽度供宿主定位。
- OHLC、分时行情、比较品种、指标与自定义标题先投影为不含坐标的行内容，再由 `layoutLegendRows` 在窗格内一次性分配连续行号；行情属于主序列标题（数据来自主行情，不注册为指标实例），各提供方不保存行号或独立定位。
- 排序是两个独立动作：上移/下移副图通过 Pane 布局命令调整可见副图顺序；上移/下移指标仅修改所属 Pane 内的实例 `ordinal`。按钮与执行入口共用相邻窗格解析规则，只有一个实例时不展示无意义的实例排序按钮；规则只读当前布局与实例集合，不区分创建或迁移来源。
- 数据视图切换（`setDataView`）更新视图与活动工作区，不创建伪指标实例；各工作区保留自己的实例与 Pane 布局，`ChartIndicatorManager` 只消费当前工作区实例。
