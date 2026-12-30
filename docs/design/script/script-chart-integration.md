# Script 接入图表

Script 是指标计算来源，复用指标定义注册表、实例生命周期、结果版本与 Plot 渲染链路。源码在 Script Worker 池中执行，不在主线程创建 QuickJS。

## 分层

```
plot-contracts   ← 中立 Plot / 指标定义 / 行情 / 绘图契约，叶子包
      ↑        ↑
    core     script
      ↑        ↑
   script-chart  ← 唯一同时依赖 core 与 script 的装配层
```

- `core` 不 import 脚本引擎；`script` 不依赖图表。`script-chart` 持有脚本文档、编译句柄与执行器，负责把完整脚本文件绑定到 core 的指标定义与计算端口。
- 浏览器组合根 `createBrowserScriptService`（`packages/vue/src/composables/chart/scriptEditor/impl/createBrowserScriptService.ts`）用 `builtinScriptSources`、Web Worker 文件池与 IndexedDB 持久化创建服务；Node/服务端组合根（`apps/server/src/compose/scripts.ts`）使用 `worker_threads` 与只读目录持久化。两者只替换存储与线程实现，不改变 `ScriptService` 契约。
- 编辑器语言服务由独立包 `@363045841yyt/klinechart-script-server` 提供，图表包按需动态加载；独立窗口页面由 `@363045841yyt/klinechart-script-editor` 提供资源。

## 执行与计算

- `createScriptService(libraries, options)` 创建文档读模型、执行器与 Worker 池，并恢复用户脚本、校验用户库、编译并注册内置源码（`options.builtinSources`）。启动恢复与管线失败以 `IndicatorFailure` 记录在 `service.failures`，不静默丢弃脚本。
- 编译由池持有的编译宿主完成（同一源码+库只编译一次，编译线程空闲回收），执行线程按脚本首次运行安装运行态；可信脚本走原生 `Function` 工厂，不可信脚本走 QuickJS。失败直接在 Worker 侧整批回传，不切回主线程执行。
- core 以指标实例身份调用定义的计算端口；script-chart 为每个活动计算身份创建独立执行会话（`createCompute`），按 `ComputeChange` 增量执行；历史修正、重置、参数或品种变化重建运行态。详见 [增量执行](./script-incremental-changes.md) 与 [活跃会话生命周期](./active-script-session-lifetime.md)。
- 脚本运行时写出 `IndicatorSeries`（Plot、fill、hline、drawing 等中立数据），失败时不提交部分结果；core 继续以既有指标版本门控、调度和渲染链路消费。

## 参数与目录

- 输入参数由脚本在 `onBar` 顶层通过 `input.*` 声明，编译器提取为定义 `inputs` 与默认值（`runtime.inputDefs` / `defaultParams` 共用同一份 `InputDef`）；`options` 下拉、周期能力解析等由 core 参数面板统一消费。详见 [局部输入](./script-local-inputs.md)。
- 脚本定义提交是原子快照：源码、修订号、目录归属与派生定义一起写入；持久化成功后才注册运行定义。重名脚本拒绝创建；已有脚本按修订号乐观并发更新。
- 用户脚本身份为 `script_<UUID>`，内置脚本只读并以其固定内置名称注册；选择器按文档身份把用户脚本归入“用户自定义脚本”分组，内置脚本归入普通指标分组。创建副本进入用户脚本保存链路。
- 参数、图表实例与标签等按完整脚本文档读取；选中脚本所在的文件夹/分组只影响目录展示，不影响计算身份。
