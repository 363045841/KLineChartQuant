# 收益表现颜色 Token

区间选择工具栏、自选股收益等业务统计文本需要按正收益、负收益和持平状态展示颜色，不能耦合到 `candleUpBody` / `candleDownBody` 等 K 线实体渲染角色，也需要独立配置。

## 契约

`ColorTokens` 声明三个必填语义角色：

- `performancePositive`：正收益或正向表现（浅色 `#0B7A50`，深色 `#22AB94`）；
- `performanceNegative`：负收益或负向表现（浅色 `#C2363B`，深色 `#FF6464`）；
- `performanceNeutral`：零收益或无法计算的中性状态（浅色 `#5A5A5A`，深色 `#9AA0A6`）。

默认色遵循当前主题的涨跌配色，浅色正负收益色额外加深以满足小号文本的 WCAG AA 对比度要求，但 Token 身份独立。Vue 消费 `--klc-color-performance-positive`、`--klc-color-performance-negative`、`--klc-color-performance-neutral`（区间选择导出与自选股面板），不再依赖 candle Token。

## 市场约定与覆盖

`withAsiaMarketColors` 交换正、负收益颜色，使中国市场的正收益显示为红色、负收益显示为绿色；中性色不交换。三个 Token 同时进入颜色预设白名单（`colorRegistry.ts` 的 `COLOR_PRESET_ITEMS` 与涨跌交换对），允许明暗主题分别覆盖。`resolveThemeColors` / `themeToCssVars` 统一生成 CSS 变量，确保市场约定和颜色预设只经过一条解析路径。

`ColorTokens` 是完整 Theme 的必填契约，内置明暗主题与预设已提供全部值；基于 `mergeTheme` 的局部覆盖不需要补齐。
