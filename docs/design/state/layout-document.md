# 图表布局文档

图表布局是可命名、可切换、可跨会话恢复的用户配置快照。契约在 `packages/core/src/engine/layout/types.ts`，存储与恢复实现在同模块 `impl/`，出口为 `index.ts`。浏览器库/归档迁移与键空间规则见 [浏览器持久化与迁移](../persistence/persistence.md)。

## LayoutDocument

界面可控配置的唯一持久化载体，存储结构由归档 codec 校验。字段：

| 字段 | 内容 |
|------|------|
| `version` | 文档格式版本，当前 `CHART_DOCUMENT_VERSION = 2`；旧格式只在存储边界迁移，运行时不读取旧格式 |
| `currentSymbol?` | `LayoutSymbolSelection`：稳定 `source` / `instrumentId` / `symbol` 与周期、复权、日期边界等序列选项；省略时沿用当前品种，`null` 表示无品种 |
| `unreadableSymbol?` | 旧存档无法解释的品种选择原文，保留到用户重新选择；运行时报告选择错误并保留未解析身份 |
| `workspaces` | `kline` 与 `timeshare` 两个视图工作区：完整用户指标实例、`paneSpecs`、每条轴的完整配置 |
| `comparison?` | 对比品种 `specs` 与退出对比时恢复的主轴 `previousScale`；当前对比刻度保存在工作区 `axes` |
| `settings?` | 图表级设置白名单子集（`DEFAULT_SETTINGS` 中当前有值的键 + `colorPresetSettings`）；轴类型/显示侧/范围不在其中 |
| `drawings?` | 已确认的用户绘图；导出始终携带数组，省略或空数组表示没有绘图 |
| `systemObjects?` | 系统对象（K 线等）的显隐、层带 z 与所属 Pane；省略使用默认 |
| `favoriteIndicatorIds?` | 布局级指标收藏，跨数据视图共享；省略恢复为空 |
| `viewport?` | `SeriesViewportSnapshot` 映射表，按序列键记住可恢复的可见时间区间 |
| `interaction` | 绘图工具栏耐久状态：`tool`、`groupMemory`、`magnetMode`、可选 `resumeMagnetMode`、`continuousDrawing`、`globalDrawingLock` |

每个工作区的 `axes` 是每条轴的完整配置（`AxisConfig { side, scale, range }`）；文档与运行时是同一份事实，导出不裁剪等于默认值的字段，文档顶层没有轴字段，也没有 `paneScaleTypes` / `axisBaseValues`。

不进入文档：`ChartSettingsExtensions` 声明的业务元数据（如分时 `preClose`）、自选列表、行情连接/源聚合配置、Agent 设置、脚本工作区、警报规则/触发记录，以及行情数据和运行时交互态（选择集合、撤销历史、hover/crosshair、临时绘图预览）。运行时状态 SSOT 仍是 `ChartStateKernel`，本文档只负责持久化边界；内置图表设置随布局保存，规则见 [浏览器持久化与迁移](../persistence/persistence.md)。

## 旧数据迁移

当前 v2 使用独立库 `@363045841yyt/klinechart-chart-documents-v2` 的 `layouts` store，按工作区归档键与迁移标记键隔离。第一次加载某工作区归档时，在存储边界读取并一次性翻译：

- 旧 v8/v6/v7 布局库 `@363045841yyt/klinechart-layouts` 的 `version` 6、7、8 文档，按来源版本先迁移旧图元（v6 → v7 → v8；v7 → v8；v8 原样），再按 v8 格式翻译工作区、完整轴配置与工具栏；
- 上一版 v1 文档库 `@363045841yyt/klinechart-chart-documents` 的 `version = 1` 文档，按旧轴覆盖字段补齐完整 `AxisConfig`，图元数组原样保留。

迁移把能识别的文档翻译成 v2。v1 与 v8 同一 id 冲突时 v1 优先，v8 同 id 文档改名为 `legacy-*` 并加「（旧版）」保留；v1/v8 都没有 `default` 时补默认布局。当前库已有 v2 归档时与之无损合并，已有文档优先、旧布局冲突同样改名保留。迁移只跑一次：检查、目标写入与标记在同一工作区提交，标记阻止重复追加；旧记录不删除、不覆盖。旧记录存在但无法转换时迁移抛错，不写标记、不写默认归档，修复后可重试；当前归档损坏时保留原记录并拒绝读写。运行时、状态与文档解码只认识 v2；完整转换、标记与合并规则见 [浏览器持久化与迁移](../persistence/persistence.md)。

## 归档与生命周期

`LayoutManager` 把具名文档写入 IndexedDB，归档形状为 `LayoutArchive`：`documents`（`Record<id, NamedLayoutDocument>`）、`activeId`、`autoSave`。归档 codec 要求版本为 2、文档 id 与键一致、含 `default` 且 `activeId` 指向存在文档，并校验工作区与轴配置结构；不合法归档拒绝读写并保留原记录。

- 默认布局 id 为 `default`、名称为「默认布局」。删除默认布局或当前活动布局被拒绝；`LayoutSummary.deletable` 仅在两者都不是时为真。
- 首次加载补齐默认文档（以当前图表快照构造，缺归档时新建）并把面板列表发布出去，再恢复活动文档；列表发布不等待图表回填、指标定义下载或行情加载。`restore: false` 时归档只作手动保存/切换的仓库，不把活动布局应用到图表。
- 创建新布局使用默认图表设置与单主窗格，不复制用户指标；复制布局使用来源文档（来源为当前活动布局时取当前尚未保存的导出快照），保留来源品种与绘图，不改变当前图表；保存带 id 覆盖指定归档并保持其 id，`name` 取入参；重命名只改名称；删除只允许非默认且非活动的归档。
- 自动保存默认开启，普通配置变化经 600ms 防抖合并；轴配置与视口滚动/缩放属于高频来源，先按 250ms 静止窗口合并再比较配置；品种切换立即入队。切换布局、创建布局前先写当前脏配置；`pagehide` 与 `dispose()` 补写最新快照。`applying` 期间（恢复快照产生通知）以及 `loaded` 尚未对齐活动布局时禁止自动保存，避免未恢复状态覆盖已存布局。
- 归档操作在 `LayoutManager` 串行队列中执行，单次失败不阻断后续操作。自动保存/补写失败写入 `layoutSaveError` 并保持 `layoutDirty` 为真；显式 `switchLayout` 在归档活动身份写入失败时恢复切换前的图表快照并拒绝调用方；启动恢复回填失败不把 `loaded` 置真，从而禁止自动保存。显式保存/删除等命令失败直接拒绝给调用方，归档内存快照只在持久化提交成功后替换。
- 恢复在一处 `batch()` 中写回指标工作区与收藏、Pane 工作区、整份图表设置、两工作区完整轴配置、工具栏快照、系统对象、对比与当前数据视图，并重建当前视图的系统指标实例 / Layer 投影；恢复时整表替换绘图并清空选择集，控制器重置绘图撤销历史。恢复先解析并提交品种身份，再应用文档，因此品种身份变化清空旧手动范围后，文档携带的手动范围成为最终值。
- 恢复产生的通知因 `applying` 不回写归档；删除/关闭标签页不删除其布局归档。

## 列表顺序

列表按 `documents` 插入顺序输出：默认布局先建，其余随创建/复制依次追加；重命名、覆盖保存不改变位置，切换活动布局只更新 `activeId` 不重排列表。

## 视口位置

`viewport` 是序列键 `instrument.id + ':' + period` 到 `SeriesViewportSnapshot { fromTime, toTime }` 的映射：`fromTime` 是可见区左缘 K 线时间，`toTime` 是右缘 K 线时间；复权不区分键（共用同一序列视图），分时不产生快照。`SeriesViewportMemory` 最多保留 200 个序列视图，超出淘汰最早写入的；导入时校验有限且 `toTime >= fromTime` 的区间，不合法项跳过。

- 导出布局前先捕获当前非分时品种的可见区间，因此活动布局总带最新滚动/缩放位置；其余键保留本次会话访问过的品种位置。
- 恢复布局时 `importMap` 整表替换内存视口表，切到对应品种/周期后由 `ChartMarketCommands` 按布局文档优先、其次当前图表记忆读取保存区间；`ensureCoverageFrom(fromTime)` 补齐历史成功后把窗口定位到 `[fromTime, toTime]`。文档未携带视口时视为空表，不沿用上一份布局的内存位置；历史覆盖不足或取数失败不把失败当切换失败。
- 滚动/缩放变更标记布局未保存并进入高频自动保存；分时视图跳过捕获。

## 绘图持久化

- 绘图复用 Kernel 的 `drawing.drawings`，与指标、设置和视口一起导出，不建立单独存储通路。新增、移动、样式修改、删除和撤销/重做产生的图元变化参与布局自动保存；选择集合与撤销历史属于运行时状态不进入文档；工具栏耐久状态随 `interaction` 保存。
- 恢复时整表替换绘图并清空选择集合，Controller 重置撤销历史；文档缺少绘图字段表示空绘图（不沿用上一份布局），新建布局显式携带空数组，复制布局携带来源绘图。保存的是时间/价格锚点、样式、参数、标签、所属 Pane 与工作区；屏幕坐标由渲染期重新计算。

## UI 入口

`TopToolbar` 的布局分组经 `LayoutMenu → useLayouts → ChartController → LayoutManager → ChartStateKernel` 接入。菜单含保存布局、自动保存开关、创建新布局与布局列表；复制、重命名在列表项右侧，删除先隐藏该项并提供撤销提示，撤销窗口结束后才提交 `deleteLayout`，提交失败恢复显示并报告错误。创建、复制、重命名共用基于 `BaseModal` 的 `LayoutNameDialog`；布局管理不注册 Agent Tool。

## 当前品种

`currentSymbol` 由 `layoutSymbolFromSpec` 生成，只保存稳定品种身份（`source` / `instrumentId` / `symbol`）与序列选项，不保存目录元数据；旧布局无法提取的原文留在 `unreadableSymbol` 直到用户重新选择。恢复时 Controller 先经数据源目录按稳定 ID/代码解析品种（旧协议只采用 id 与 source 匹配结果；过期应答被取消），再通过现有主序列切换入口提交品种与布局；解析失败的布局界面部分仍恢复（该次恢复的当前主品种为空）并把未解析选择保留为可重试状态，导出不把其写成空品种。品种变化参与自动保存并立即入队；新建布局沿用当前品种，复制布局保留来源品种；旧文档缺少 `currentSymbol` 时保留当前选择，显式 `null` 正常清空主品种，`unreadableSymbol` 走选择错误边界。标签页旧存档的 `spec` 不是该字段的来源。
