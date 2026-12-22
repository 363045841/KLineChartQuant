# 颜色预设的渲染消费

## 问题

颜色预设编辑器写入 `ColorTokens` 的顶层字段，但部分渲染器读取遗留别名或无消费方的字段，导致修改预设后画面不变：

- K 线画笔只取 `candleUpBody` / `candleDownBody`，把边框矩形并入实体批次，影线也复用实体色。
- 轴列文字色取自 `text.secondary` 与 `label.text`，而不是 `axisText` 与 `crosshairLabelText`。
- 成交量脚本使用 `Color.green` / `Color.red` / `Color.gray`，绕开了 `volumeUp` / `volumeDown` / `volumeNeutral`。
- 前景覆盖需要同步多个同义字段，说明前景 / 正文 / 脚本前景存在重复状态。

## 决策

1. 渲染器只消费颜色预设中的最终语义 Token。轴列直接读取 `axisText` 与 `crosshairLabelText`；成交量脚本输出 `@token:volumeUp` / `@token:volumeDown` / `@token:volumeNeutral`，由既有脚本颜色解析器按当前主题、亚洲涨跌约定与用户覆盖取值。
2. 蜡烛几何仍按颜色关系选择合并：只有边框色等于实体色时才把边框并入实体；只有影线色等于实体色时才允许实体与影线合并。颜色不同时分别生成并提交实体、边框、影线批次，并把颜色拆合判定写入保留几何的版本键，避免切换覆盖后复用旧几何。
3. 前景只有 `ColorTokens.foreground` 一份事实来源：图例、指标与渲染器直接读取它；脚本 `Color.foreground` 由脚本颜色解析器映射到 `colors.foreground`，不再在 `scriptPalette` 或 `text.primary` 保存副本。`applyColorPresetOverrides` 只做字段合并，不做别名同步。
4. 颜色预设白名单只保留真实有渲染消费方的字段，并补齐成交量中性色 `volumeNeutral`。`gridMinor`、`axisLine`、`axisTick` 与 `alertActive/Triggered/Muted` 仍是主题 Token，但不再出现在颜色预设编辑器；需要时可随对应网格、坐标轴刻度或告警绘制一并接入。

## 范围

本决策不新增网格/坐标轴刻度/告警绘制。颜色编辑器只提供能改变画面的配置项，避免出现用户可编辑但修改后画面不变的死配置。
