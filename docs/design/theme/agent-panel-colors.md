# 图表与 Agent 共用界面配色

`packages/core/src/foundation/tokens/interface-colors.ts` 是 Pro 默认深浅界面配色的唯一来源，由 `pnpm tokens:build` 从 DTCG `scheme/{light,dark}.tokens.json` 生成。图表画布、坐标轴、浮层、工具栏、自选股与 Agent 的通用表面、控件、边框和文字共用 `--klc-color-ui-*` Token；Agent 面板直接消费这些全局 Token，不再保存重复的面板色表，也不维护 `--agent-*` 颜色映射（`--agent-*` 变量只表达局部几何与层级）。

## 默认界面色板

- 深色界面以冷黑为基底：背景 `#151619`、周围工作区/表面 `#1B1E24`、卡片 `#20242C`、输入 `#1D2027`、浮层 `#232730`、控件底 `#272C36`、hover `#2F3542`、选中 `#2A303C`、边框 `#303643`、正文 `#ECEFF5`、辅助文字 `#B0B8C7`、交互强调 `#626D82`。行情与指标保留数据颜色；开启态使用反相强调 `active #E6EAF2` / `onActive #151619`。
- 浅色主题使用对应的白灰层次，取值见 [浅色界面](./light-neutral-interface.md)。预设风格（Exchange/Terminal/Zen/Quant）通过 DTCG 预设覆盖界面角色，正文颜色不随预设漂移，见 [主题预设](./theme-presets.md)。

## Agent 表面与几何

Agent 面板的表面只有两个来源，都在 `packages/vue/src/features/agent/components/agent-surface.css`：

- `.agent-raised-surface`（抬升面：Composer 输入框、上下文胶囊、注入预览按钮）：`--klc-color-ui-card` 底色、`--agent-control-radius`（= `--klc-radius-md`，8px）圆角、`--klc-elevation-raised` 阴影；深色再叠 2% 顶部薄光（`linear-gradient` + `ui.text` 2%）。
- `.agent-bordered-surface`（描边面：提问卡、设置卡片这类信息块）：`--klc-color-ui-card` 底色、1px `--klc-color-ui-border`、同一圆角，无投影。

使用约定：

1. 一个浮层只有一层表面：外层已经是该表面时，内部内容不得重复加同类底色或阴影，避免同色叠两层、圆角处露出另一层。
2. 激活/展开/hover 态用 `linear-gradient(hover, hover)` 叠加而不是直接替换 `background`，避免半透明 hover 色把不透明表面变成洞。
3. 会遮住其它区域的浮层内容交给浮层原语（`BasePopover`）承载，不塞进装饰性容器；上下文栏的注入预览就是 `BasePopover`，栏本身高度恒定、不动态预留展开高度。
4. 消息编辑框继续使用透明背景，不消费这套表面材质。

## 共享几何与排版

- `.agent-workspace` 声明共享几何变量：`--agent-control-radius`（`--klc-radius-md`）、`--agent-gutter`（12px）、`--agent-chip-height`（26px）、`--agent-bar-pad`（8px）、局部层级 `--agent-z-bar`（1）/`--agent-z-drawer`（10）；Composer、上下文条与时间线尾部预留由它们推导。
- 圆角只有四档：表面与控件 `--agent-control-radius`（8px）、微型元素 `--klc-radius-xs`（4px）、胶囊 `--klc-radius-full`、圆点 `50%`。
- 字号走 Foundation 标度：正文 13px（`--klc-text-copy-13-*`）、元信息 12px（`--klc-text-12-*`）、代码/工具元数据 11px 等宽（`--klc-text-11-mono-*`）；标题与说明使用 `--klc-text-{14,16,20}` / `--klc-text-label-*`。
- 图标尺寸只有一个面板标准：`agent-icon.css` 在 `.agent-workspace` 与 teleport 的设置弹窗作用域 `.agent-settings-dialog` 上声明 `--agent-icon-size: 16px`，布局与装饰图标消费它；按钮命中区与图标档位由 ReUI 风格的 `BaseButton` 共享档位决定（面板操作按钮使用 `icon-compact` = 24px 命中区 / 16px 图标），不再由各业务组件单独覆盖尺寸。

## 按钮状态与颜色角色

- Agent 面板在 `.agent-workspace` 与 `.agent-settings-dialog` 上声明 `data-hover-feedback="off"`，由 `packages/vue/src/styles/interaction.css` 统一关闭后代按钮的 hover 底色/边框/文字色与链接下划线；图标 hover 动效、键盘 `focus-visible`、展开/选中态与列表行 hover 保持不变。按钮原语（`BaseButton` / `BaseChipButton` / `BaseToggle` / `ControlTrigger` / `BaseTabs`）各自拥有状态变量，Feature 样式只选择共享档位和形状，不写按钮 `:hover`，也不通过局部选择器覆盖原语内部几何或图标尺寸，stylelint 对 `features/agent` 做门禁。
- 输入框表面使用 `--klc-color-ui-card`；`colors.agent` 只保留 `composerControlBackground` / `composerControlHover`（Composer 的模型与思考力度按钮共用，默认取 `ui.controlBackground` / `ui.hover`）以及 `userMessage` / `backdrop` / `panelShadow`。不保留 `composerInputBackground` 这类与 `ui.card` 重复的角色。
- 上下文栏悬浮在输入区上沿：自身透明、宽度随内容收缩，右侧空白不属于这一层，因此不需要 `pointer-events` 补丁；它不占时间线高度，时间线按 `--agent-chip-height` + 栏内边距推导尾部预留空间。
- 只读开关通过共享 ToggleSwitch 的颜色变量消费工作区配色；警告与错误继续使用对应的状态色 Token。
