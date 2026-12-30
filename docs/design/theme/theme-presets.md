# 主题预设

## 范围

提供 Pro、Exchange、Terminal、Zen、Quant 五种风格（`THEME_PRESETS`，`foundation/tokens/presets/impl/themePresets.ts`）。每种风格都提供 Light / Dark 变体，切换风格不强制修改用户明暗偏好；缺失或未知预设回退为 Pro（`DEFAULT_THEME_PRESET = 'pro'`）。

预设只覆盖颜色：共享控件间距、字号、字族与动效始终沿用基础主题与 Foundation Token，预设不改变它们，也不增删指标、改变工作区布局或功能。

## 独立维度与单一数据源

- `settings.theme` 使用 `light | dark | auto`，默认值 `DEFAULT_THEME_MODE = 'dark'`；`auto` 跟随系统 `prefers-color-scheme`。
- `settings.isAsiaMarket` 是独立红涨绿跌开关，风格选择不读取也不写入它。
- `settings.colorPresetSettings.preset` 保存风格标识，省略时为 Pro。
- `settings.colorPresetSettings.light/dark` 是按颜色注册表路径保存的用户覆盖；切换风格不清空覆盖，`normalizeColorPresetSettings` 只接受具体颜色值，拒绝 `@token:` 别名与未知键。

解析流程（`theme-china.ts`）：`预设基底（resolveBaseTheme）→ withAsiaMarketColors 交换涨跌对 → applyColorPresetOverrides 用户覆盖 → resolveTheme 挂载对应 mode 的 foundation`。`resolveThemeColors` 保留渲染器接口并复用同一解析流程；`themeToCssVars` 输出间距/字体/基础 Token，它们不随预设改变。Tooltip 和颜色编辑器同样使用最终颜色。

## 交互浮层取色

预设改写画布与界面表面，不改变交互浮层的语义：十字线标签（右轴价签、底轴时间签、副图指标价签）在浅色下是「前景底 + 背景字」，深色下是「控件底 + 前景字」，两种模式都是暗底浅字；深色下不得把标签反相成近白底块。`themePresets.test.ts` 对每个预设校验这一关系。

## 五种风格

| 风格 | 视觉策略 |
| --- | --- |
| Pro | 原版深浅基底，数据优先 |
| Exchange | 分层面板；浅色使用中性灰，深色保留琥珀强调 |
| Terminal | 冷灰面板、高对比边框与文字 |
| Zen | 灰绿表面、极弱网格 |
| Quant | 蓝紫研究工作面，多色指标；已有十色分类色盘映射到指标 |

涨跌、成交量与收益颜色继承原版基底（亚洲市场仅交换涨跌对）；品牌强调色不作为上涨或下跌颜色。十色分类色盘不重新发明，未覆盖指标继续复用原有 Token。

## 表层角色的派生关系

预设颜色来自 DTCG 源（`dtcg/preset/*.tokens.json` 与 `visual-mapping.tokens.json`），`pnpm tokens:build` 直接生成 `presetColors.ts`，运行时主题只消费生成结果。

- 浅色预设的 `ui.surroundBackground` / `noticeBackground` / `inputBackground` / `popover` 等 chrome 角色可按预设覆盖，未覆盖项沿用 Pro 浅色中性档；深色预设的 `ui.surroundBackground` 取预设 `surface`，`noticeBackground` / `inputBackground` 取预设控件底色，`popover` 取预设浮层表面，`chartNavigationBackground` 取控件底色，`agent.composer*` 取预设卡片/控件/悬停档。
- **预设不改写正文颜色**：`ui.text` / `ui.textSoft` / `ui.muted` / `ui.secondaryButtonText` / `foreground` 一律沿用模式基色（浅色 `#11151C` / `#5D6677` / `#4B5363`，深色 `#ECEFF5` / `#8891A2` / `#B0B8C7`），换预设不改变正文与辅助文字色相。图表内容色（轴文字、十字线标签、tooltip 文字等）跟随各自预设色板。
- 一个区域只画一层底色：父级画了，子级保持透明（菜单/导航根与活动标签填充取与标题栏同色，边界由栏内轮廓负责）；列表/菜单 hover 用 `ui.hover` 叠加而不是改写父级背景。
- 图例遮罩 `color.legendBackground` = `chartBackground` + 80% 不透明（`0xCC` alpha），由图例渲染器直接消费；组件不用 `color-mix` 现算半透明底。
- 组件里不写 `light-dark()`，也不用 `[data-theme='dark']` 补丁补色差；模式差异落在 Token 与预设源里（`agent-surface.css` 的 `data-theme` 仅用于既有 CSS 规则，不改写 Token 选择逻辑）。

## 设置入口与验证

设置入口在统一设置窗口的“外观 / 主题”页，与明暗模式控制并列展示（`ChartThemeSettings.vue` / `ThemePresetPanel.vue`）。选择立即通过既有设置持久化和 Controller 快照生效，设置窗口不保存草稿，也没有确认/取消动作。卡片使用当前生效模式下的 Token 绘制预览；`auto` 模式按实际生效主题显示预览，实际图表继续跟随系统。

测试覆盖五风格 × 两种明暗 × 两种市场方向、序列化恢复、用户覆盖优先级、基底不被污染、间距/字号/动效不被预设改写、未知预设过滤、正文颜色不漂移、图例遮罩与十字线标签取色、独立偏好保留。
