# 设计 Token 体系

## 范围

Token 源是 DTCG 2025.10 JSON，经 Style Dictionary v5 生成 Theme 的 TS/CSS 与独立的 Foundation Token 层（圆角、字阶、间距、密度、阴影层级、动效、层级、断点、品牌强调色、字体角色）。Theme 层承载颜色、旧 spacing/typography 与可选 `foundation`；`lightTheme` / `darkTheme` 不携带 `foundation`，其 CSS 输出为冻结基线。

## 源与构建

```
packages/core/src/foundation/tokens/dtcg/
  kcq.resolver.json            DTCG Resolver Module 2025.10：sets + modifiers（preset × mode）
  foundation/*.tokens.json     与 mode、preset 无关：Theme 基础族（theme-base）+ 基础 Token 与字体角色
  scheme/{light,dark}.tokens.json  Pro 基底，按 light.* / dark.* 分支并存
  preset/*.tokens.json         预设视觉色表与正式语义 Token 映射（visual-mapping）
  mode/{light,dark}.tokens.json    生成的选择器：把选中分支别名到公开名称（勿手改）
```

解析顺序为 `foundation → scheme → preset → mode`。别名在全部源合并后统一解析（Resolver 规范要求），预设可同时覆盖两种 mode，两个 modifier 互不依赖。Style Dictionary 尚不支持 Resolver，由 `packages/core/scripts/tokens/build.mjs` 枚举 5 预设 × 2 模式的 10 个排列，每个排列交给 Style Dictionary 做别名解析与 DTCG → CSS 值转换。

| 命令 | 作用 |
| --- | --- |
| `pnpm tokens:build` | 写入全部生成文件 |
| `pnpm tokens:check` | 只校验；与磁盘不一致时退出码 1（`pipeline.test.ts` 也会执行） |

生成物：

| 文件 | 内容 |
| --- | --- |
| `theme-base.ts`、`interface-colors.ts`、`theme-light.ts`、`theme-dark.ts`、`presets/impl/presetColors.ts` | 既有 Theme 源与预设颜色文件，由 DTCG 生成 |
| `foundation.ts` | 基础 Token：`lightFoundation` / `darkFoundation` / `foundationTokens` |
| `packages/core/design-tokens/css/theme.<preset>.<mode>.css` | 每个排列的 Theme 层 `--klc-*`，与运行时 `themeToCssVars` 逐字节一致 |
| `packages/core/design-tokens/css/foundation.css` | 基础 Token：`:root` + `[data-theme='light'/'dark']` |
| `packages/core/design-tokens/css/font-roles.css` | 字体族/字重默认角色变量 |
| `packages/core/design-tokens/dtcg/kcq.bundle.resolver.json` | 内联全部源的单文件解析器，供外部消费 |

`rgba()`、`hsl()`、`transparent` 这类无法由 hex 还原的原文写入 `$extensions["io.github.363045841.kcq"].css` 以保持逐字节输出；em 字距用 `number` + `$extensions[…].unit = "em"` 表达；`tabular-nums` 这类 CSS 关键字放在分组的 `$extensions[…].keywords`。

## 消费

- **Vue / 运行时**：`resolveTheme(mode, isAsiaMarket, colorPresetSettings)` 返回带 `foundation` 的 Theme；`useChartTheme` 经 `themeToCssVars` 输出变量并绑定到图表根节点 `:style`，同时写入 `document.body` 的 CSS 变量与背景色，并设置 `document.documentElement.style.colorScheme`。`lightTheme` / `darkTheme` 本身不带 `foundation`。
- **静态 CSS**：引入 `design-tokens/css/foundation.css`；明暗块按 `[data-theme='light'|'dark']` 选择。
- **TS**：`import { foundationTokens } from '@363045841yyt/klinechart-core'`，类型 `FoundationTokens`；`Theme.foundation` 为可选字段，手写 Theme 无需补齐。
- 命名规则：路径逐段 kebab 化后用 `-` 连接，`radius.sm` → `--klc-radius-sm`，`text.label.13.fontSize` → `--klc-text-label-13-font-size`。

## Token 清单

| 组 | 变量 | 取值 |
| --- | --- | --- |
| 圆角 | `--klc-radius-{0,xs,sm,md,lg,xl,full}` | 0 / 4 / 6 / 8 / 12 / 16 / 9999px |
| 字阶 | `--klc-text-{11,12,13,14,16,20,24,32,48,72}-*` + `11Mono` | 字号/行高/字距，20 及以上带 fontWeight；字距随字号收紧 |
| 角色 | `--klc-text-label-{12,13,14,16,20}-*`、`--klc-text-copy-{12,13,14,16,20,24}-*` | 引用字阶；单行标签与多行正文 |
| 数字 | `--klc-text-numeric` | `tabular-nums` |
| 间距 | `--klc-space-{2,4,8,12,16,24,32,40,48,64,80,96,160}` | 2–160px |
| 密度 | `--klc-density-{compact,default,comfortable,touch,hit-target,hit-target-touch}` | 24 / 32 / 40 / 48 / 24 / 44px |
| 阴影 | `--klc-elevation-{1,2,3,hairline,raised}` | 浅色阴影 + hairline；深色表面提亮 + 软阴影；`raised` 为布局内抬升面（受光顶线 + 0.5px 环 + 两层软阴影） |
| 动效 | `--klc-motion-ease-{standard,out,in-out,drawer,expo}`、`--klc-motion-dur-{0,press,fast,base,slow,sheet,toast}`、`stagger`/`loader-delay`/`loader-min`/`flash`/`fade` | 唯一动效标度；`flash` 500ms / `fade` 1000ms，减少动效时关闭 |
| 层级 | `--klc-z-index-{base,chart-overlay,sticky,dropdown,popover,modal,toast,tooltip}` | 0 / 10 / 100 / 1000 / 1010 / 1100 / 1150 / 1200 |
| 断点 | `--klc-breakpoint-{sm,md,lg,xl}` | 640 / 768 / 1024 / 1280px |
| 品牌 | `--klc-brand-accent`、`--klc-brand-accent-text` | `#4C77C6`；文字浅色 `#456FBD` / 深色 `#537ECD` |
| 字体角色 | `--klc-font-{family,weight}-{ui,mono,brand,brand-cjk}` | HarmonyOS Sans 500 / JetBrains Mono 400 / Outfit 600 / HarmonyOS Sans 500 |

旧的 `--klc-spacing-*`、`--klc-typography-*` 保持不变。动效只有一套，由 foundation 统一提供；`Theme.motion` 已删除，`ThemeOverride` 不再接受 motion 覆盖；`themeToCssVars` 只在 Theme 带 `foundation` 时输出 `--klc-motion-*`/`--klc-radius-*` 等基础变量，不输出旧 `--klc-motion-duration-*`/`-easing-*`。

动效在界面层的收敛点：`packages/vue/src/styles/motion.css`（`prefers-reduced-motion` 全局策略、唯一旋转指示器 `.klc-spin`、图标反馈 `.klc-motion-icon-feedback`）与 `packages/vue/src/composables/ui/motion.ts`（JS 动画读取 token 与 reduced-motion 判断的唯一入口）。组件内不写时长/缓动字面量。

共享样式文件从 `<script setup>` 导入（打包一份、全局生效），不使用 `<style scoped src>`；该约束由 `scripts/check-style-src.mjs` 在 `pnpm lint` 中强制。`stylelint.config.mjs` 与 `scripts/lint/stylelint-plugin-klc.mjs` 禁止 `packages/vue/src` 中的原始颜色、长度、z-index、字体族与字重（`--klc-*` Token 是唯一来源），并对 settings 文件禁止旧 Token 与变量兜底。

## 字体角色与继承

- `foundation/font-family.tokens.json` 定义字体角色的字体栈和原生字重；构建生成 `font-roles.css` 为首屏提供默认值，运行时主题及 Canvas 使用同一源生成的令牌。
- `fonts.css` 注册随包字体字面并导入 `font-roles.css`；`typography.css` 在工作台、图表、标签栏、独立编辑器和浮层统一应用 UI 角色，并关闭合成粗体。
- 表单控件、占位符和标题继承所在排版环境。组件用字号、行高和前景色表达层级，代码、等宽数字和品牌字使用各自的字体角色；`klc/no-raw-font-family` 与 `klc/no-raw-font-weight` 检查局部覆盖。

## 调色板提案与对比度

- `pnpm tokens:palettes` 读取每个 preset × mode 当前解析出的输入，在 OKLCH 中生成 12 级语义色阶提案，写入 `design-tokens/proposals/palettes.{json,md}`（本地生成产物，不入库）。运行时主题不读取这些文件，Canvas 颜色不变；输入为 base/accent/contrast/neutralTint，另以品牌色、涨跌色、warning、danger 为锚点生成彩色阶梯，报告附 WCAG/APCA 检查。
- `contrastGate.test.ts`（随 core 测试运行）对 5 预设 × 明暗 × 涨跌约定（绿涨/红涨）共 20 个组合、每个组合 27 组声明的前景/背景对执行 WCAG 2 AA：文字 4.5:1，组件与图形 3:1；半透明颜色先与底色合成再计算。当前不达标项记录在 `__tests__/contrast-known-failures.json`，测试只在出现新失败或已知失败进一步变差时报错；涨跌颜色不允许进入已知清单。
- `pnpm tokens:contrast` 生成 `design-tokens/reports/contrast.{md,json}`（本地生成产物，不入库），APCA 仅作建议（文字 |Lc| ≥ 60、组件 ≥ 45）；`pnpm tokens:contrast --update-known` 在评审接受后重写已知清单。

## 不变量与测试

- `pipeline.test.ts`：生成文件与源同步；每个 preset × mode 的 Theme CSS 与 `themeToCssVars(resolveTheme(…))` 逐字节一致，运行时预设颜色由同一份 DTCG 源生成；`foundation.css`/`font-roles.css` 与运行时变量一致。
- `foundation.test.ts`：锁定基础 Token 取值，并校验字距随字号收紧、同心圆角、层级单调、两种 mode 键集一致、品牌色在 Pro 表面满足 AA、`lightTheme`/`darkTheme` 不带 `foundation`、`resolveTheme` 各 preset/mode 都挂载对应 foundation。
- `contrastGate.test.ts`：见上节。
- `baseline.test.ts.snap`：锁定 `lightTheme` / `darkTheme` 的 Theme CSS 输出基线。
