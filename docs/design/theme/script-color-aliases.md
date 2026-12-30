# 脚本颜色别名（scriptPalette）

## 契约与分层

`plot-contracts` 的 `Color` 枚举用 `@` 别名表达脚本常用色（如 `Color.Red = '@red'`），宿主在渲染前把别名解析成当前主题色。主题不能在脚本层决定，只能在宿主解析颜色的那一刻决定；脚本无主题输入，切换主题只重投影渲染状态，不重跑金融计算。

| 层 | 位置 | 负责 |
| --- | --- | --- |
| 契约 | `packages/plot-contracts/src/color.ts` | 别名是什么：`Color` 枚举、别名清单、`parseScriptColor` |
| 语义 | `packages/core/src/foundation/tokens/` | 别名映射到 `scriptPalette.*`；`foreground` 直接映射 `ColorTokens.foreground`；`colorRegistry.ts` 是唯一路径表 |
| 解释 | `packages/core/src/foundation/tokens/scriptColorResolver.ts` | 把 `@token:*` 路径、别名 + alpha 解析成当前主题色值 |

别名集合从 `Color` 的取值派生；`ScriptColorPalette` 类型是 `Record<Exclude<ScriptColorAlias, 'foreground'>, ColorValue>`，契约增删别名时主题 tokens 缺键/多键会编译失败。18 个别名里除 `foreground` 外有 17 个独立色值，只写在 DTCG 源（`dtcg/scheme/{light,dark}.tokens.json`），由 `pnpm tokens:build` 生成到 `theme-{light,dark}.ts`，并进入 `contrastAudit` 的脚本颜色配对门禁；`foreground` 复用画布前景 Token。`Color.*`、`@token:*` 与取色器 Token 预览共用同一解析器与注册表，不维护第二套别名色值表。

`Color.White` / `Color.Black` 保持绝对色：用于标签文字和彩色底块上的叠加，不随主题变化，因此不是主题别名。

## 约定

- 只有以 `@` 开头的值走主题解析，其余字符串一律按 CSS 颜色直传；十六进制、`rgba(...)`、命名色继续有效。
- alpha 用末尾拼接表达：`Color.Teal + '80'` → `@teal80`；别名只含字母，alpha 只含十六进制数字，从末尾裁两位唯一还原别名。
- 未知别名抛 `TypeError`，不退化成透明或默认色。
- `@token:path` 直接按 `colorRegistry` 路径读取最终颜色；`scriptColorTokenCssVar` 只把无 alpha 的主题引用转换为 CSS 变量。

## 唯一的解析点

解析发生在「契约数据 → 渲染状态」的投影处，渲染器永远见不到 `@`：

- 绘图：`projectPlots` 的集合分支（`readCollectionPlots`）解析颜色、逐 bar 颜色、箭头方向色与填充色。
- 图元：`projectDrawingsForFrame` 解析 `DrawingStyle` 的 `stroke` / `fill` / `textColor` 与参数颜色；用户手绘的十六进制颜色原样透传。
- 不在 `rendering/primitives/impl/colors.ts` 解析：它按字符串缓存 RGBA，preparer 只创建一次，换主题会拿到旧值。

## 失效与缓存

- 绘图：`ChartIndicatorManager` 以 `ColorTokens` 引用为投影身份，主题变化即重投影。
- 图元：图元层在 `ChartRenderer.drawingVersion` 中包含 `theme$`、`isAsiaMarket`、`colorPresetSettings`，主题切换使图元层失效。
- 脚本 `createScriptColorResolver(colors)` 是 `ColorTokens` 的纯函数，换主题必须用新的 `ColorTokens` 重新创建，不跨主题缓存结果。

## 对比度与落盘

- 浅色别名按 3.8:1 起调，深色别名按 6.2:1 起调，留出预设画布差异的余量；`contrastAudit` 为每个脚本别名声明 `colors.scriptPalette.<alias>`（`foreground` 为 `colors.foreground`）与画布的配对。
- 落盘的图元保存别名本身（如 `@red`），导出/导入按字符串处理；用户手绘与旧数据里的 CSS 颜色不受影响。图元样式编辑器读取原始字符串，脚本创建的图元不进入选中/编辑链路。
