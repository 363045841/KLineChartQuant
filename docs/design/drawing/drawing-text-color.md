# 绘图文字颜色与字号的唯一模型

本文规定绘图图元文字颜色与字号的归属和投影方式；不覆盖文字排版布局与标签几何。

## 单一归属

文字颜色与字号属于图元样式，只存放在 `DrawingStyle`：

- `DrawingStyle.textColor` 是可选颜色覆盖；`fontSize`、`bold`、`italic` 属于同一样式模型。
- `DrawingText` 只保留内容与排版：`value`、`align`、`verticalAlign`、`offsetY`（逻辑像素，正数向上，默认 0）。
- 文本工具与 `box.new` / `label.new` 的内容都写入 `DrawingText.value`；脚本 API 的 `text_color` / `size` 参数在创建入口写入 `style.textColor` / `style.fontSize`，脚本签名保持兼容。
- `rectangle`、`label` 等形状定义不再覆盖文字图元样式，文字图元直接消费 `drawing.style`。

## 归一化与渲染回退

- 绘图文档归一化（`drawingNormalization.ts`）按形状 `styleSpec()` 补齐默认样式；样式目录中 `textColor` 的默认值是默认描边色。显式 `textColor: 'inherit'` 在归一化边界解析为 `stroke`，不留给消费层兜底。
- 由脚本 API 直接产出的对象在创建时只携带部分样式字段；渲染端以 `style.textColor ?? style.stroke` 取值，未指定文字颜色时跟随描边色。`fill` 缺省同理跟随 `stroke`。
- 颜色别名/Token 只在当前主题的投影边界解析（`resolveDrawingColors`）；解析器按当前主题创建，不能跨主题缓存。换主题后必须重新投影。

## 约束

- 新增绘图定义不得在定义层重新组合文字颜色或解析颜色别名；颜色必须留在 `DrawingStyle`（或语义参数）中，由唯一颜色边界解析。
- 新增文字字段不得在 `DrawingText` 中重新引入颜色或字号副本。
- 渲染层只消费已解析的最终 `DrawingStyle`，不认识 `@alias` / `@token:`。
