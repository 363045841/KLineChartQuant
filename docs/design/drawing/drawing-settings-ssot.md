# 绘图设置数据流 SSOT

本文规定绘图样式、参数、文字、标签、工具栏与迁移的单一事实来源；不覆盖各形状的具体几何算法（见各工具文档与 `packages/core/src/engine/drawing/shape/`）。

## 样式目录是唯一声明源

`shape/style.ts` 的 `DRAWING_STYLE_FIELDS` 声明所有可编辑样式属性（`stroke`、`strokeWidth`、`strokeStyle`、`arrow`、`fill`、`pointRadius`、`textColor`、`fontSize`、`bold`、`italic`），每项包含 label、group、字段类型、范围/选项与默认值。

- `defaultStyleSpec(options)` 按形状能力从目录选取字段并生成完整默认样式；`StyleSpec.fields` 与 `StyleSpec.defaults()` 是设置面板、写入校验与 Agent schema 的唯一来源。
- 手绘工具、Agent 工具与 `DrawingDocument` 的样式校验都消费 `DRAWING_STYLE_FIELDS` / `allStyleFields()`，不维护第二份 schema 或枚举表。
- `arrow` 是正交字段（`none | start | end | both`），线型仅保留 `solid | dashed | dotted`；脚本 `LineStyle` 的箭头值只在 line API 边界映射为 `arrow`，持久化模型不保留第二种表示。
- `fontSize`、`bold`、`italic` 与 `textColor` 属于文字样式字段；字体字符串由唯一文本绘制入口拼装。

## 填充透明度与语义颜色

- 不存在 `DrawingStyle.fillOpacity` 或独立填充透明度状态；`withAlpha` / `multiplyAlpha` 是颜色 alpha 的唯一工具，填充透明直接写在颜色值里。
- 日期与价格范围、多空计划等工具的方向色/盈亏色是语义参数（`params.profitColor` / `params.lossColor` 等）或不暴露无效 `fill` 控件；几何通过在颜色上做 alpha 合成表达默认透明度，不覆盖用户可编辑的 style 字段。
- `params` 中的颜色字段（含 `levelList[].color`）与 style 颜色在同一投影边界由 `resolveDrawingColors` 使用同一主题解析器解析；几何不得读取未解析的 `@token:` / `@alias`。
- 命中检测与帧投影共用 `resolveDrawingColors` 与帧快照；新增调用几何的入口必须先接入颜色边界。

## 参数与文字模型

- 每个形状的 `params` 是类型化 codec（`defaults / parse / parseInput / migrate / fields`）：`parseInput` 严格拒绝未知键，`parse` 归一化已知字段用于持久化读取，`migrate` 只在旧文档迁移边界使用。支持字段类型包括 `number`、`boolean`、`lineStyle`、`color`、`text`、`select`、`period`、`levelList`。
- 文字类工具以 `DrawingObject.text`（`DrawingText.value`）为唯一内容；`labels` 只表示几何元素上的命名标签。`defaultText()` 在归一化边界写入缺省文字。
- 形状通过 `anchorSpec()` 声明输入槽位、持久槽位与物化规则；放置手势由 `placement: 'click' | 'drag'` 声明，`drag` 必须恰好两个输入锚点，注册表在注册期校验。
- 标签目标由形状的 `labelTargetSpecs(params)` 声明（显示名、可用位置、是否支持上下侧、默认目标）；`drawingLabels.ts`、设置面板、渲染布局与 Agent 说明共同消费这一份 spec，不再维护名称表与硬编码默认目标。

## 边界归一化

创建、导入与设置 patch 在领域边界一次性解析 params、补齐 style 与默认 `extend`、清洗 labels 与颜色；渲染与几何只读归一化结果。线延伸统一使用 `DrawingObject.extend`；价格行为类工具（FVG / 订单块 / 流动性）的 `params.extend` 是其领域状态枚举，不是线延伸的第二份表示。

## 工具栏目录

`model/impl/drawingToolbar.ts` 的 `DRAWING_TOOLBAR_CATALOG` 唯一声明一级大类与 section 的标题、顺序和归属；`DrawingType.group` 指向 section，工具顺序沿用 `BUILTIN_DRAWING_TYPES` 注册顺序。空 section 与空大类由 `resolveDrawingToolbar()` 丢弃。Vue 只按 kind 绑定图标与消费解析结果，不再维护工具栏数组。

当前目录的大类和 section：`lines`（线条、通道、箭头、叉线）、`fibonacci-gann`（斐波那契、江恩）、`patterns`（基础形态、艾略特、谐波）、`measure`（测量）、`shapes`（几何形状）、`annotations`（标注）、`priceaction`（价格行为）、`geometry`（几何）、`stamps`（标记）。

## 布局迁移链

当前布局文档版本为 `CHART_DOCUMENT_VERSION = 2`，数据库为 `@363045841yyt/klinechart-chart-documents-v2`；旧布局只在存储边界一次性迁移，运行时只认识 v2 文档与当前形状模型：

- `layoutArchiveMigration.ts` 读取旧 v8 布局库与 v1 文档库，把工作区、轴配置、指标实例与工具栏快照转换为 v2 文档。
- `layoutDrawingMigration.ts` 把旧 v6/v7 图元迁移到 v8 形状：v7 补齐样式默认值、把旧 Fib `levels: number[]` 迁移为档位对象并把 `level:<ratio>` 标签重映射到 `level:<index>`；v8 把 `fillOpacity` 合并进 `fill` 的 alpha、把脚本 `strokeStyle.arrow_*` 转为正交 `arrow`、把平行通道 `params.extend` 搬到顶层 `extend`、把文本工具 `labels.inside` 搬到 `DrawingText`、把多空计划 `showLabels` 改名 `showText`、为圆弧/曲线补透明填充保持旧外观。
- 绘图模板库（`@363045841yyt/klinechart-drawing-templates`）有自己的 v1 → v2 升级步骤，把旧 `style` 子集与首条标签位置迁移为当前 `settings` 路径。
- 迁移后文档直接使用目标名与当前字段；运行时不再执行旧格式重写或兼容分支。
