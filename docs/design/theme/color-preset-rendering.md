# 颜色预设与渲染消费

## 唯一事实来源

颜色系统只保留一条数据链路：

```text
DTCG scheme / preset（唯一颜色值源）
  → tokens:build 生成主题、预设颜色、CSS 变量
  → colorRegistry（唯一路径、分组、涨跌交换与脚本别名契约）
  → core 主题解析（预设基底、市场约定、用户路径覆盖、脚本颜色解释）
  → 渲染器 / UI 只消费最终颜色
```

- `ColorTokens` 不包含 legacy 指标颜色家族，也不在 `scriptPalette` 之外保存重复别名；颜色角色按用途声明（`ui`、`agent`、`palette`、`scriptPalette`、行情/图表/组件专用角色）。
- `colorRegistry.ts` 声明唯一颜色路径空间、预设分组与可编辑项、涨跌交换对和取色器常用颜色入口；路径读取、不可变覆盖和脚本别名映射都通过这份注册表。
- 颜色预设覆盖使用路径键的扁平快照（如 `candleUpBody`、`ui.text`），`applyColorPresetOverrides` 只做路径写入，不维护影子字段；覆盖值必须是具体颜色，`@token:` 别名被拒绝。
- 主题预设的运行时颜色由 `tokens:build` 从 DTCG 直接生成到 `presetColors.ts`，不手写第二套视觉主题映射。

## 渲染器消费

- K 线按颜色关系选择几何合并：边框色等于实体色才把边框并入实体，影线色等于实体色才允许实体与影线合并；颜色不同则分别提交实体、边框、影线批次，并把拆合判定写入保留几何版本键。
- 成交量脚本输出 `@token:volumeUp` / `@token:volumeDown` / `@token:volumeNeutral`，统一由脚本颜色解析器按当前主题和用户覆盖取值。
- 坐标轴直接读取 `axisText` 与 `crosshairLabelText`。
- 图例、指标和脚本前景统一读取 `foreground`，不再维护副本。
- 所有渲染器通过 `resolveThemeColors(mode, isAsiaMarket, colorPresetSettings)` 取最终 `ColorTokens`；主题、涨跌约定或配色覆盖变化会使对应图层失效并重绘/重投影。

## 颜色编辑器

- 颜色预设编辑器按 `COLOR_PRESET_GROUPS` / `COLOR_PRESET_ITEMS` 自动生成全部可编辑项，显示当前生效主题颜色；可切换明暗主题分别配置覆盖。
- 颜色修改立即应用到图表（`ColorPresetPanel` 发出 `update:colorPresetSettings` → 设置页 `applyColors` → `updateSettingsFacade`）；设置弹窗不保存草稿，也没有最终确认提交。
- 取色器选择常用主题色时保留 `@token:` 引用；只有颜色预设编辑器按 literal 模式写入解析后的具体色值（`normalizeColorPresetSettings` 会拒绝别名覆盖）。
