# Fib 档位的对数价格选项

本文规定 `fib-retracement` / `fib-extension` / `fib-extension-trend` 的 `params.logScale` 生效条件与轴门控边界；不覆盖 Fib 档位视觉（见[斐波那契锚点视觉](./fib-anchor-visuals.md)）。

## 参数与计算口径

- 仅三个水平 Fib 工具提供 `params.logScale`（布尔，默认 `false`，字段声明 `requiresLogScale: true`）。
- 有效口径 = `params.logScale && 当前渲染轴实际生效为对数`。轴不是对数时按价格差计算，但存储值保留；切回对数轴后自动恢复生效。文件/布局持久化保留每图选择，切换坐标轴不改写参数。
- 非对数口径：`price = base + ratio × (swingEnd − swingStart)`。
- 对数口径：`price = base × (swingEnd / swingStart)^ratio`。两锚点工具 `base = swingStart`（回撤 `reverse=false` 时交换摆动两端，等价 0% 在第二锚点）；趋势扩展 `base = C`、摆动仍为 A→B。
- 非正价格在对数口径下无法表示：`logarithmicLevelPrice` 返回 `NaN`，该档被跳过（不画线、不生成填充带、不进入 `priceRange`）。
- 非对数轴上设置面板把该字段标记为 `disabled`（灰显、不可交互），不删除已存值。

## 轴门控单一来源

- 轴实际生效判定由 `isEffectiveLogScale(scaleType, range)` 回答：范围含非正价格时对数轴按线性投影并返回 `false`；`PriceScale` 投影与设置侧共用这一规则。
- 设置侧用 `resolveDrawingRenderAxis` 解析图元渲染轴（指标图元取 owner 轴，用户图元取 Pane 主轴），再用已提交轴配置与当前 Pane 显示范围调用 `isEffectiveLogScale`；多选时任一目标轴非生效对数轴即不可用。不静默把缺失配置降级为不可用。
- 几何侧：`resolveShapeGeometry` 解析参数后调用 `applyAxisGates`，把带 `requiresLogScale` 的参数归零；形状只读生效后的 `params.logScale`，不出现轴判断分支。
- `field.requiresLogScale` 是“仅对数轴可用”的唯一声明源；新增同类参数只声明一次，设置禁用（`withAxisAvailability`）与几何门控同时生效。

## 范围

江恩箱/扇/方、Fib 扇/通道/时间区等不提供该选项：它们的几何不是摆动区间内的价格插值。

## 约束

- 参数保存的是用户分析选择，不随坐标轴自动改写；“轴是否可用”由统一的生效判定决定。
- 交易与显示都不允许未解析轴门控的 `logScale` 直接进入形状几何。
