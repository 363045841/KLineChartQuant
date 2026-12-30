# 完整脚本作为指标定义来源

**一份完整的脚本文件是指标定义的唯一来源。** 文件通过 `defineIndicator` / `defineAlert` / `defineLibrary` 声明，编译后以 `IndicatorSourceDocument`（`trusted?`、`identity`、`revision`、`source`、`folder`、`definition`）随运行定义一起提交；源码、目录与定义只有一份快照，不存在独立源码 Map 或寄存器中间态。

## 生命周期

`script-chart` 的 `createScriptService(libraries, options)` 在启动时恢复持久化工作区（目录、用户库、用户脚本），校验库并运行指标管线编译和注册内置源码（`builtinSources`）与用户定义。`read` / `list` 同步读取已提交快照；`create` / `update` / `remove` 等待持久化事务完成后才提交运行定义。

| 动作 | 语义 |
|---|---|
| `create(source, trusted?, folder?)` | 校验声明并编译整份文件；名称冲突、非法输入或存储失败时拒绝注册 |
| `createIndicator(source, folder?)` | 只接受 `defineIndicator` 源码；库/警报源码在任何写入前失败 |
| `read` / `list` | 从已提交快照读取，不重新执行用户脚本 |
| `update(id, source, expectedRevision, trusted?)` | 使用打开时的 `revision` 做乐观并发；不允许改变文档种类；内部定义 ID 保持稳定 |
| `remove(id, expectedRevision)` | 仍被警报引用的脚本、仍被其它脚本引用的库拒绝删除；删除定义并释放执行句柄与输出 |
| `createFolder` / `removeFolder` | 文件夹按文档种类隔离；删除目录子树前检查库引用与警报引用，失败不产生部分删除 |
| `dispose()` | 终止脚本 Worker 与编译线程，释放定义/句柄；销毁后注册计算入口不可用 |

脚本目录修订后，计算中枢取消变更定义的旧任务并清除对应结果，再通过新定义装配计算器；其它定义的任务与结果继续复用。目录/管线失败以 `IndicatorFailure` 记录在 `service.failures`（来源、阶段、键、名称、错误）。

## 计算身份

定义提交将 `IndicatorSourceDocument` 放进 `IndicatorMetadata.document`；`runtime.revision` 来自文档版本。定义对象在更新时被替换，其 `identity` 对象变化使计算 Hub 重建该定义的计算器并触发重算，即使行情与参数不变。每个活动计算身份通过定义的 `createCompute()` 创建独立执行会话，最后一个消费者离开或定义被替换时 `dispose()`。

## 库与提交事务

- 库是同一机制下的文档：语法 `defineLibrary(name, members, state?)`，依赖通过 `importLibrary(name)` 解析；保存库时先用一个临时指标编译校验其可加载，再持久化并发布目录版本。
- 指标/警报保存事务顺序：编译/校验 → 身份/名称冲突检查 → 持久化完整工作区 → 提交定义到 core；任一步失败归还编译句柄、保留当前已提交版本。
- 用户库与宿主注入库共用 `resolveScriptLibraries` 解析；内置库由 `builtinLibraries` manifest 提供（见 [脚本库与序列](./script-library.md)）。

## 约束

- 修改输入默认值、名称或默认位置会更新目录并影响之后创建的实例；已有实例保留用户参数与布局位置，定义更新不自动迁移实例状态。
- 定义注册表是唯一目录事实来源；`ScriptDocumentStore` 的列表与读取由注册表和库文档视图派生，不缓存第二份源码。
- 每个 Context/原生作用域设置独立的脚本隔离边界；可信原生执行不构成安全沙箱。
