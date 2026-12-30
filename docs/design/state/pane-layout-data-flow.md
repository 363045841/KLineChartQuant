# Pane 配置与异步指标内容的数据流

本文规定持久化 Pane 配置、用户交互与异步指标定义就绪之间的单向数据流；持久化边界见 [浏览器持久化与迁移](../persistence/persistence.md)，几何算法见 [Pane 配置、几何与指标实例的边界](pane-layout-state-boundaries.md)。

## 状态边界

- 布局文档保存指标实例的 `instanceId`、`indicatorId`、`paneId`、`ordinal`、可选 `hidden`/`timeframeVisibility` 与 `params`，以及完整的 `paneSpecs` 顺序/可见性/高度权重和每个工作区的完整轴配置；运行时不保存 main/sub 运行时角色或独立 `paneRatios`。
- `paneSpecs.ratio` 是高度权重的唯一来源；`paneRatios` 只是当前工作区从 `paneSpecs` 派生的只读接口，不重复持久化。
- `PaneState` 与指标定义注册表解耦：恢复布局时一次性恢复全部 Pane（含尚未注册或加载失败的指标所在 Pane）及其比例。
- `IndicatorState` 保存全部实例配置，不因目录尚未发布而隐藏或删除实例；`ChartIndicatorManager` 只把已注册定义送入计算与 Layer 投影，定义就绪后补充内容，不创建或调整 Pane。
- `LayoutManager` 先以完整快照原子发布布局配置（内核 `applyLayout` 一次 `batch()` 写入），控制器再异步调用 `runtime.definitions.load(collectLayoutIndicatorIds(document))` 加载定义；定义加载失败只记录日志，不把布局恢复当成失败，也不等待原生模块下载后才发布布局。
- 定义注册表/脚本服务只在定义完成编译与执行器装配后注册定义；注册表写入定义表后用同一个 `batch()` 发布 `revision` 与 `commits` 快照，后续投影与计算不会看到未准备好的执行器。

## 写入方向

```text
IndexedDB 布局归档 → Kernel 用户配置 → Pane 运行时容器与像素布局
脚本读取 / 编译 / 注册 → 就绪定义 → 计算与 Layer → 填入已有 Pane
用户增删 / 拖拽 / 排序 → PaneManager / 边界拖动命令 → Kernel 配置 → 自动保存
```

- 容器尺寸、DPR 与最小高度约束只影响本次像素投影，不写回用户比例。用户拖动边界时，才把实际像素分配转换为新的配置权重；回到原点恢复原始权重。
- 新增 Pane 先按公式得到初始相对份额（已有可见权重之和除以“已有可见 Pane 数量 + 2”），再与已有可见 Pane 一起按可见总和归一化；已有 Pane 之间的权重比保持不变（只有一个 price Pane 时首个副图为 3:1）。显隐与最小高度约束不改变配置比例。
- 脚本显式修改主副图归属属于用户内容变更：`PaneManager.instances.move` 在 `batch()` 中原子迁移实例归属和 Pane 配置（必要时回收源空副图），不能靠目录重算悄悄改变布局。布局恢复一次提交两个数据视图工作区的配置；运行时命令作用于当前活动工作区。
- `PaneManager` 是实例与容器布局的唯一领域写入口；投影协调者单向消费状态快照，指标定义就绪只触发内容投影，Panes 的数量、顺序和权重只由恢复或用户领域命令改变。

## 持久化

当前布局文档版本为 `CHART_DOCUMENT_VERSION = 2`，独立库 `@363045841yyt/klinechart-chart-documents-v2`；归档形状、codec 校验、自动保存与旧 v6/v7/v8 及 v1 布局的一次性迁移规则见 [浏览器持久化与迁移](../persistence/persistence.md) 与 [布局文档](layout-document.md)。`paneRatios` 不落盘；旧归档中的重复权重字段、旧轴键由存储边界迁移规则处理，运行时只读当前 v2 工作区结构。

## 验证边界

`packages/core/src/engine/layout/__tests__/layoutManager.test.ts` 与 `engine/__tests__/chart.panes.test.ts` 覆盖：恢复尚未注册的多个指标时首次 Pane 顺序/比例/轴偏好即完整，逐个注册定义只改变内容；容器缩小再放大、DPR 改变、重绘与布局恢复不改写用户比例；新增 Pane、边界拖动、主副图迁移、工作区切换及新版本 IndexedDB 的保存和重载。
