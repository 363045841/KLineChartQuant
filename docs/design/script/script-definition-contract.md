# 脚本指标定义契约

## 中立定义

指标定义的形状归属叶子包 `plot-contracts`（`packages/plot-contracts/src/definition.ts`）；脚本按它产出定义，core 按它消费。注册表、实例生命周期、调度与渲染仍归 core。

`IndicatorDefinition` 的核心字段：

- 元数据：`kind: 'indicator' | 'alert'`、`id?`、`name`、`title?`、`info?`、`position?: 'main' | 'sub'`（警报无位置）、`format?` 等。
- 输入声明：`inputs: InputSchema<P>`，由 `InputDef` 组成（默认值、标题、数值范围/步长、字符串选项、周期输入 `periodInput`）。
- 计算端口：`compute(options: IndicatorComputeOptions<P>): IndicatorComputeResult | Promise<...>`，接收 `{ bars, params, market?, change?, realtime? }`，返回 `IndicatorSeries`（以及可选的警报事件与参考线绑定）；可选 `createCompute?: () => IndicatorCompute<P>` 创建有独立 `dispose()` 的有状态会话。

`position` 只表示“默认添加位置”（主图叠加或独立副图），不叫 `pane`：core 的 `pane` 是运行时窗格实例（`paneId` / `PaneSpec`）。脚本层对外使用 `Position.main` / `Position.sub` 枚举，持久化声明为 `'main' | 'sub'`，缺省放副图。警报脚本没有 `position` / `format` / 绘图上限等指标专属字段。

计算端口不是 `onBar`：`onBar` 是脚本引擎在 VM/原生作用域内的执行模型；消费方只看到“给定行情和参数返回 `IndicatorSeries`”。脚本执行器在内部创建常驻会话，顶层代码执行一次，逐 bar 调用 `onBar`，并实现增量执行、报警与释放语义。

源文本身份由 `IndicatorSourceDocument`（`trusted?`、`identity: 'builtin' | 'user'`、`revision`、`source`、`folder`、`definition: IndicatorSourceDefinition`）持有，随提交定义进入 `IndicatorMetadata.document`。

## 归属

| 层 | 拥有 |
|---|---|
| `plot-contracts` | 中立定义、输入声明、行情/Plot/Drawing/期权契约、Plot 采集器与组装器 |
| `script` | 语义编译、声明校验、QuickJS/原生执行会话、运行时库协议、Worker 协议与编译线程 |
| `script-chart` | 文档/目录/持久化事务、编译句柄与 `ScriptService`、定义绑定与执行句柄、指标管线注册 |
| `core` | 定义注册表、实例生命周期、参数面板、Pane、计算调度、渲染与图例 |
| `script-server` | 编辑器语言服务（TypeScript 语义）与身份改写 |

## 装配边界

- `script-chart` 持有脚本文档与执行端口，Core 适配器把脚本声明转换为 `IndicatorMetadata` 并通过 `DefinitionRegistry` 注册；注册表只消费完整对象，没有类、私有 Symbol 或扫描生成入口。
- `createCompute` 的执行会话绑定到计算身份而不是编译定义：同一身份的参数/行情复用会话，最后一个消费者离开、定义被替换或仓库销毁时调用 `dispose()`。
- 系统 Layer 不参与这条指标管线，见 [单向运行时投影](../indicator/indicator-instance-runtime.md)。
