# 绘图附属文本与标签

本文规定绘图图元命名标签与 `DrawingText` 正文的边界、目标解析、写入/编辑和迁移规则；不覆盖各形状的具体布局公式。

## 两种文本通道

- **命名标签**：`DrawingObject.labels` 以图元目标名索引，值为 `{ text, position, side? }`，每个目标最多一条可多行标签。目标由形状能力声明，线、区域、轮廓、档位等几何元素通过 `labelTarget` 关联标签。
- **正文内容**：文本类工具与 `box.new` / `label.new` 的正文保存在 `DrawingText`，只包含 `value / align / verticalAlign / offsetY`；颜色与字号属于 `DrawingStyle`（见[文字颜色模型](./drawing-text-color.md)）。

## 标签目标

- 目标清单由 `DrawingType.labelTargetSpecs(params)` 声明（`DrawingLabelTargetSpec`：`id`、显示名、可用位置、是否支持上下侧、默认目标）；`drawingLabelSpecs / drawingLabelTargets / drawingLabelTargetName / defaultLabelTarget` 与设置面板 `LabelsField` 都消费这一份声明，不维护第二份目标名称表。
- 目标集合可随参数变化（例如 Fibonacci 的 `level:<index>` 按档位数组索引寻址，调整比例不会改变关联）；没有目标的种类拒绝 `labels` 并返回明确错误。
- 常见目标：线和箭头 `line`；十字线 `horizontal` / `vertical`；矩形 `top / right / bottom / left / inside`；平行通道 `base / opposite / median / inside`；平滑顶底与不相交通道 `base / opposite / inside`；回归通道 `median / upper / lower / inside`；Fibonacci 档位 `level:<index>`。
- 文档统一用字面量 `\n` 保存换行；设置框显示为真实换行，绘制与命中按行拆分。形状的顶点名、比例读数、POC 读数等属于几何读数，不进入 `labels`。

## 校验与编辑

- 创建与更新都在领域边界按 kind 和当前 params 校验目标：非法目标整笔拒绝，错误列出可用目标；`DrawingDocument.applySettings` 在参数落定后校验 labels，Agent `drawings_write` 直接透传同一领域 patch。
- 更新按目标合并：省略目标保留旧值，`null` 删除，其余目标整体替换；`drawingLabels.ts` 的 `parseDrawingLabels` / `applyDrawingLabelsPatch` 是唯一实现。
- `LabelsField` 的目标列表、默认目标（`defaultLabelTarget`）及位置/上下侧选项全部来自 spec；设置面板与就地编辑读写同一标签模型；帧投影按目标名把标签附着到带 `labelTarget` 的原语，不再由 Vue 或形状定义各自布局。

## 绘制协作

- 线段/箭头标签按 `start | center | end` 取几何位置，叠加法线偏移（上侧/下侧），绘制与命中共用 `resolveLineLabelLayout` 与 `lineLabelBaseline`；旋转角按可读方向折叠。
- 区域（`area`）与闭合轮廓由 `resolveAreaLabelLayout` 按包围盒水平内缩；`shape/paint.ts` 为 `area` 与开放 `polyline` 声明 `inside` 目标，矩形延伸时省略侧边不绘制、相邻边保留各自标签。矩形/Box 正文仍由 `DrawingText` 与 `resolveRectLabelLayout` 排版。
- 标签只是几何元素的附属文字；修改图元时随图元移动、复制、显隐与删除；命中路径与绘制共享同一帧几何和文字度量。

## 存储边界

当前布局文档版本为 2（`@363045841yyt/klinechart-chart-documents-v2`），旧布局只读一次并迁移到 v2；运行时不识别旧标签形状：

- v7 图元迁移把 Fibonacci 旧标签键 `level:<ratio>` 按迁移后的档位数组索引改写成 `level:<index>`，不存在的比例标签被移除。
- v8 图元迁移把文本工具（`kind: 'label'`）的 `labels.inside.text` 搬到 `DrawingText.value`，`position` 映射为 `align`（end→right、center→center、start→left），删除旧 `labels.inside`。
- 运行时 `normalizeDrawingLabels` 只保留当前 `drawingLabelTargets(kind, params)` 声明的目标；旧记录不会进入当前文档基线，旧数据库仅作为迁移来源保留。
