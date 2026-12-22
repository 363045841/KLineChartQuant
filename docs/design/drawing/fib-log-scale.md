# Fib 档位的对数价格选项

## 背景

TradingView 的 Fib Retracement 与 Trend-Based Fib Extension 在 Style 页提供一个每图勾选项
`Fib levels based on log scale`：选项只在对数轴下可用，默认关闭；切换图表的坐标轴本身不会
改写已保存的选择，只有轴为对数且勾选时才按等比计算档位。Vela 的绘图层则完全不处理对数，
所有档位始终按价格差计算。

## 决定

- 只在 `fib-retracement` / `fib-extension` / `fib-extension-trend` 上提供
  `params.logScale` 布尔参数，默认 `false`。
- **有效口径 = `params.logScale && 当前轴实际生效为对数`**。轴不是对数时按价格差计算，但
  存储值保留；切回对数轴后自动恢复生效。
- 关闭时：`price = base + ratio × (swingEnd − swingStart)`。
- 打开时：`price = base × (swingEnd / swingStart)^ratio`。两点工具
  `base = swingStart`（回撤反转时交换摆动两端）；趋势扩展 `base = C`、摆动仍是 A → B。
- 非正价格在对数口径下无法表示，该档返回 NaN 并被跳过：不画线、不生成填充带、不并入
  `priceRange`。
- 非对数轴时设置面板把该字段标记为 `disabled`（灰显、不可交互），不删除已存值。

## 轴门控只在一处

- 轴实际生效判定由唯一函数 `isEffectiveLogScale(scaleType, range)` 回答：`PriceScale` 投影与
  设置侧共用这一份规则；范围含非正价格时按线性投影，返回 false。
- 设置侧用 `resolveDrawingRenderAxis` 解析图元的渲染轴（指标图元取 owner 轴，用户图元取
  Pane 主轴），再用已提交轴配置与当前 Pane 显示范围调用 `isEffectiveLogScale`；多选时任一
  目标图元所在轴不是对数轴即不可用。设置侧不复制判定，也不静默把缺失配置降级为不可用。
- 字段声明 `requiresLogScale: true`，是“仅对数轴可用”的唯一声明源。
- 几何侧：`resolveShapeGeometry` 解析参数后调用一次 `applyAxisGates`，把受限参数归零；
  形状只读 `params.logScale`，不出现任何轴判断。
- 设置侧：`getDrawingSettings` 调用 `withAxisAvailability` 标记 `disabled`。
- 刷新侧：Core 暴露派生信号 `drawingSettingsKey`，只编码影响设置声明的事实（标的与周期、
  图元归属、轴实际生效的对数状态）。内容不变时字符串不变，下游不会收到通知；Vue 只订阅
  这一份来源并重读设置，不再自行枚举 `axisConfigs` 等轴信号。
- 以后新增“仅某轴可用”的参数，只需在声明里标一次，不用写进工具代码。

## 为什么不是“全自动跟随坐标轴”

- 坐标轴是显示设置，切换它不应该悄悄改写用户保存的分析选择。
- 同一张对数图上可以同时存在按价格差和按等比的 Fib；轴只决定“能不能用”，选择仍归图元。
- 每图参数随文档持久化，重开或换设备结果一致；默认关闭与 TradingView / Vela 的默认行为
  一致。

## 范围

江恩箱 / 扇 / 方、Fib 扇 / 通道 / 时间区不提供该选项：它们的几何定义不是“在摆动区间内
给价格插值”，TradingView 的帮助页也没有为这些工具列出该开关。

## 验证

- `pnpm type-check` 通过；
- `packages/core` 的 `src/engine/drawing` 用例覆盖：默认按价格差、勾选且轴为对数时 0.5 档
  为两锚点几何平均、趋势扩展 100% 为 `C × (B/A)`、勾选但轴非对数时仍按价格差、旧文档
  缺少字段时按关闭解析；
- 设置侧用例覆盖：非对数轴把受限字段标记为 `disabled` 且保留已存值。
