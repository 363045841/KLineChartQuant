# 颜色预设的渲染消费

## 问题

颜色预设编辑器写入 `ColorTokens` 的顶层字段，但部分渲染器读取遗留别名或无消费方的字段：

- K 线画笔只取 `candleUpBody` / `candleDownBody`，把边框矩形并入实体批次，影线也复用实体色；`candleUpBorder`、`candleDownBorder`、`candleUpWick`、`candleDownWick` 的用户覆盖没有绘制效果。
- 轴列文字色取自 `text.secondary` 与 `label.text`，而不是 `axisText` 与 `crosshairLabelText`。
- 成交量脚本使用 `Color.green` / `Color.red` / `Color.gray`，绕开了 `volumeUp` / `volumeDown` / `volumeNeutral`。
- `foreground` 覆盖未同步给图例主文字与脚本 `Color.foreground` 仍读取的遗留别名。

## 决策

1. 渲染器只消费颜色预设中的最终语义 Token。轴列通过 `resolveAxisPalette(colors)` 统一映射到 `axisText` 与 `crosshairLabelText`；成交量脚本输出 `@token:volumeUp` / `@token:volumeDown` / `@token:volumeNeutral`，由既有脚本颜色解析器取值。
2. 蜡烛几何仍按颜色关系选择合并：只有边框色等于实体色时才把边框并入实体；只有影线色等于实体色时才允许实体与影线合并。颜色不同时分别生成并提交实体、边框、影线批次，并把两个颜色判定写入保留几何的版本键，避免切换覆盖后复用旧几何。
3. 颜色覆盖在 `applyColorPresetOverrides` 顶端派生遗留别名：显式覆盖 `foreground` 时同步 `text.primary` 与 `scriptPalette.foreground`。未提供覆盖时仍返回原 `ColorTokens` 对象，不改变缓存与引用语义。

## 范围

本决策不新增图表元素。`gridMinor`、`axisLine`、`axisTick` 及告警三个颜色 Token 目前没有渲染消费方，不通过伪造映射改变它们；需要时应先设计对应的网格、坐标轴刻度或告警绘制。
