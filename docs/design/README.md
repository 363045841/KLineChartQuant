# 设计文档

本目录按语义模块组织设计文档。每篇描述对应模块的**当前契约与边界**，不是实施计划或历史记录。

**硬性约定**：`docs/design/` 根目录只允许存在本 `README.md`；所有设计文档必须放入下表的语义目录，并在对应目录的 `README.md` 登记。新增目录必须先在本表登记说明。

编写、修改、归档和删除文档的规则统一见 [文档规范](../contributing/documentation.md)。

## 目录总览

| 目录 | 范围 |
|------|------|
| [`agent/`](agent/README.md) | Agent 工具、图表上下文、会话桥接、宿主与 Pi durable |
| [`architecture/`](architecture/README.md) | 运行时所有权、投影协调、状态与错误边界、设置 schema、计算中枢 |
| [`axis/`](axis/README.md) | 价格轴配置、宽度、范围、轴控件布局与轴持久化 |
| [`chart/`](chart/README.md) | 图表级样式、K 线/成交量/Footprint、十字线、右键菜单、图表捕获与导航 |
| [`comparison/`](comparison/README.md) | 对比视图与对比写原语 |
| [`conventions/`](conventions/README.md) | 模块布局、目录约定、控制器标识与测试夹具 |
| [`data/`](data/README.md) | 行情源、连接器、实时流、品种规格、协议契约与数据传输 |
| [`drawing/`](drawing/README.md) | 绘图模型、命令、交互、渲染、Fib、通道与绘图设置 |
| [`history/`](history/README.md) | 已移除旧结构、历史收敛记录与已被替代的方案 |
| [`indicator/`](indicator/README.md) | 指标实例、目录、模板、收藏、放置与查询 |
| [`input/`](input/README.md) | 键盘快捷键与命令输入 |
| [`legend/`](legend/README.md) | 主图/副图图例、图例工具条与图例样式 |
| [`persistence/`](persistence/README.md) | 持久化框架、数据库登记、旧格式迁移与存储边界 |
| [`platform/`](platform/README.md) | 桌面/Web/移动端宿主壳、Vue 桥接与发布 |
| [`plot/`](plot/README.md) | Plot 模型、投影、原语与各类 Plot 输出 |
| [`rendering/`](rendering/README.md) | 渲染管线、帧几何、文本批处理、渲染器注册与可见性 |
| [`script/`](script/README.md) | 脚本语言、编译器、Worker、编辑器、脚本库与运行错误 |
| [`server/`](server/README.md) | 无头读取服务 |
| [`session/`](session/README.md) | 市场会话、交易时段与最新价倒计时 |
| [`state/`](state/README.md) | StateKernel、Pane/工作区、布局文档与状态边界 |
| [`theme/`](theme/README.md) | 主题、Design Token、颜色预设与界面配色 |
| [`timeshare/`](timeshare/README.md) | 分时 / 五日分时的存储、几何与指标 |
| [`ui/`](ui/README.md) | 通用 UI 控件、弹窗、导航、滚动面与 CSS 规范 |
| [`viewport/`](viewport/README.md) | 视口状态、槽位、滚动调度、网格同步与范围预设 |
