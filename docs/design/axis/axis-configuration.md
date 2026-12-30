# 轴配置、文档与绘图工具栏契约

## 事实分层

- **事实层**：Kernel 里的完整轴配置与绘图工具栏快照。同步、权威、唯一可写。
- **派生层**：由完整配置 + 对象内容派生的轴声明（身份、角色、可见性、格式）。只读，不落盘。
- **帧层**：Pane、PriceScale、轴列几何、解析后的范围。只服务渲染、命中和菜单定位；不回答「设置是什么」，也不进入导出。

默认值只在轴创建时出现一次。读取方不查询默认值、不补字段、不降级、不重算轴配置；配置缺失就是非法状态。

## 轴身份

轴属于 Pane 的量纲组，身份只由 `axisGroupId(paneId, groupKey)` 生成（`engine/pane/axisGroups.ts`）：

- `price`：价格序列与主图指标共用；
- `indicator:<definitionId>`：同一指标定义在同一 Pane 内共用；
- `drawing`：没有数据对象的 Pane 内绘图共用。

不存在对象稳定轴，也不存在全局价格轴常量。价格序列的特殊性由轴上的 `isPriceSeries` 能力表达；移动价格序列到另一个 Pane 时，它采用目标 Pane 的 `price` 轴配置，旧配置不随对象迁移。

## 轴配置

每个工作区保存每条轴的完整配置（`engine/pane/axisTypes.ts`）：

```ts
type AxisConfig = {
  side: 'left' | 'right'
  scale:
    | { type: 'linear' | 'log' }
    | { type: 'percent'; base: { mode: 'auto' } | { mode: 'manual'; value: number } }
  range:
    | { mode: 'all' | 'bars' | 'ratio' }
    | { mode: 'manual'; range: PriceRange | null } // null 表示等待首帧回填
}
```

- **创建**：轴第一次出现时由创建策略写入完整配置；分时工作区的价格轴初始值为左侧 + 百分比（自动基准），其余轴为右侧 + 线性 + `all`。默认值只在此时读取。
- **读取**：投影直接使用配置；分时与对比期间都按已存配置渲染，比较激活不覆盖价格轴刻度。
- **能力**：`isPriceSeries`、可用范围模式只决定菜单能选什么、命令能否提交，不改变已存配置。
- **手动范围**：只在 `range.mode === 'manual'` 时存在；没有已初始化范围时命令拒绝写入。

Pane 状态只保存布局规格；轴状态只保存完整配置。两者不互相夹带。

## 图表文档

`LayoutDocument` 当前版本常量 `CHART_DOCUMENT_VERSION = 2`，使用独立库 `@363045841yyt/klinechart-chart-documents-v2`（`engine/layout/impl/layoutDatabase.ts`）。文档是用户可控配置的唯一持久化载体：

- 每个工作区：指标实例、Pane 布局规格、完整轴配置 `axes`；
- 顶层：品种选择（`currentSymbol`/`unreadableSymbol`）、比较规格与退出前主轴刻度（`comparison`）、设置白名单子集、绘图、系统对象、指标收藏、按标的/周期/复权/视图键的视口记忆、绘图工具栏耐久状态（`interaction`）；
- 文档顶层没有轴字段，也没有 `paneScaleTypes` / `axisBaseValues`。

旧 v8 / v1 归档只在存储边界做一次性迁移（`layoutArchiveMigration.ts`）：旧对象轴键映射到 `axis:<pane>:<group>`，覆盖值补全为完整 `AxisConfig`，旧图元按版本迁移到当前形状；结果写入 v2 库，旧库记录原样保留。运行时、状态和文档解码不保留旧格式分支。迁移失败不写默认 v2 归档，修复旧记录后可重试；已有 v2 归档与旧布局按合并规则保留已有文档。

恢复是一次原子写入：指标、收藏、Pane、设置、轴配置、工具栏、绘图与比较规格在同一次 `batch` 中提交。先提交品种身份，再应用文档，避免身份变化清空刚恢复的手动范围。

导出是纯快照（`ChartStateKernel.exportLayout`）：不触发 capture、不读帧缓存、不裁剪等于默认值的字段，也不因切换工作区裁剪其他工作区的配置。

## 绘图工具栏

工具栏状态是 Kernel 里的一份快照（`DrawingToolbarSnapshot`）：

```ts
interface DrawingToolbarSnapshot {
  tool: DrawingToolId
  groupMemory: Partial<Record<DrawingToolbarGroupId, DrawingToolId>> // 排除当前组
  magnetMode: MagnetMode
  resumeMagnetMode?: ActiveMagnetMode // 仅磁吸关闭时存在
  continuousDrawing: boolean
  globalDrawingLock: boolean
}
```

工具切换与分组记忆一次提交；磁吸关闭时只记录恢复档位。交互控制器和 Vue 都只读这份快照，不保存第二份副本；创建会话时不回写默认值。`range-select` 是临时测量模式，不进入文档。

## 布局与绘制

图表只有一个绘图矩形和左右两条轴带。每条轴在配置里声明显示侧，轴列按侧落带；轴带宽度由 `estimateAxisWidths`/`ChartAxisColumns` 解一次，所有 Pane 共享该侧总宽，逐轴列几何由 `layoutSideAxisColumns` 展开（详见 [统一轴宽估算](./axis-width-estimation.md)）。菜单、命中、时间轴和十字线使用同一份几何，不在消费方事后对齐。

## 关键不变量

- 两个工作区的轴配置互不覆盖，切换工作区与重载后保持一致。
- 文档里的轴配置就是运行时配置；不存在读取时用代码默认值补字段的路径。
- 添加首个对比品种时，K 线主价格轴写入百分比并保存进入前的刻度配置；移除最后一个对比品种时把先前刻度写回主价格轴并清除恢复记录。比较线以等价价格渲染。
- 主价格 Pane 添加绘图不会额外声明轴；只有完全无数据对象的 Pane 才有 `drawing` 轴。
- 启动恢复后立即导出，保存时的手动范围不被清空。
- 设置后立即读到的有效值等于将要持久化的值，不等下一帧。
- 工具栏重载后与关闭前一致；失效工具（非耐久工具）在存储边界被拒绝。
- 单轴操作都按 `axisId` 寻址；Pane 级纵向平移只批量作用于该 Pane 的全部手动轴，不存在「窗格唯一轴」的隐式入口。
