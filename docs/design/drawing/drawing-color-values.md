# 绘图颜色值的统一管道

本文规定绘图颜色从输入、存储、投影到几何/渲染的唯一解析与规范化边界；不覆盖主题 Token 的定义与生成（见 [主题与颜色 Token](../README.md) 及 `packages/core/src/foundation/tokens/`）。

## 唯一解析入口

`packages/core/src/foundation/tokens/colorValue.ts` 是颜色字符串的唯一解析与规范化入口：

- 主题引用：`@token:<path>`，路径只允许字母、数字、下划线和点。
- 脚本主题别名：`@alias` / `@aliasAA`，由 plot-contracts 的 `parseScriptColor` 解析颜色名与两位十六进制 alpha。
- CSS 具体颜色：3/4/6/8 位 hex、`rgb()/rgba()`、`hsl()/hsla()`、CSS 命名颜色、`transparent`。
- 非法格式、空串或非法 Token 路径直接抛出 `TypeError`，不降级为透明或默认色。

`normalizeColorValue()` 的输出格式唯一：`@token:path` 保留；脚本别名保留为 `@alias`（alpha 小写）；具体颜色统一为小写 `#rrggbb`，带透明度时为 `#rrggbbaa`。

`withAlpha()` / `multiplyAlpha()`（`colorAlpha.ts`）复用同一解析器，只做 alpha 数学：脚本别名保留别名后缀并追加两位 alpha；其他颜色输出规范 hex + alpha；主题 Token 必须先经主题解析落成具体色值，直接传入会报错。

## 边界归一化

绘图文档在创建、更新、设置 patch、导入/恢复边界经 `drawingNormalization.ts` 的 `rewriteDrawing()` 归一化颜色：

- 样式字段按 `DRAWING_STYLE_FIELDS` 中 `kind === 'color'` 的目录遍历（`shape/colorFields.ts: mapDrawingStyleColors`）。
- 参数颜色由 `type.params.fields()` 中 `params.*` 的 `color` 字段及 `levelList[].color` 统一遍历（`mapDrawingParamColors`）。
- 归一化只用于存储边界；渲染与几何不重复猜测颜色格式。

Vue `ColorPicker` 在用户输入、屏幕取色、常用色选择后同样写出规范化结果（`useColorPicker.ts` 调用 `normalizeColorValue`）；主题预设色保留为 Token 引用。

## 渲染投影

`geometry/impl/drawingFrame.ts` 的 `resolveDrawing(drawing)` 在构造帧投影时统一调用 `resolveDrawingColors`（`geometry/impl/resolveDrawingColors.ts`）：

1. 用 `normalizeColorValue` 规范化颜色值；
2. 用当前主题的 `ScriptColorResolver`（`createScriptColorResolver`）把 Token / 别名解析为最终 CSS 颜色；
3. 返回解析后的完整 `style` 与 `params`。

帧投影、命中检测（`HitTester`）、拖拽与价格范围都消费同一份 `DrawingFrame` 解析结果，几何层只处理确定性的最终颜色；换主题或配色覆盖会重建解析器并重新投影。

## 约束

- 几何与绘制不得自行解析颜色格式或接受 `@token:` / `@alias` 未解析值。
- 非法颜色在输入/解析边界显式失败；消费层不允许静默 fallback 为透明或默认色。
- 新增颜色字段必须声明在样式目录或形状参数 `fields()` 中，才能自动进入归一化与投影管道。
