# 测量、多空计划与 Fib 扩展

本文规定 `date-price-range`、`position` 与三种水平 Fib 工具的当前参数、锚点、几何与读数契约；不覆盖临时会话标尺、交易日历或其它形状工具。

## 参数与档位 codec

- 设置字段统一由 `SettingField`（`number`、`boolean`、`select`、`color`、`lineStyle`、`levelList` 等）声明；设置面板与 Agent 消费同一份声明。
- `DrawingDocument` 在命令输入和 settings patch 使用形状 `parseInput` 严格校验参数并拒绝未知键；持久化/内部快照读取使用 `parse` 补齐已知字段；旧参数形状在布局存储边界由 `migrate` 一次性迁移。几何层不兼容旧格式，也不静默兜底非法参数。
- `shape/levels.ts` 是江恩与斐波那契共用的档位 codec：新数据写 `DrawingLevel { ratio, color, enabled }`，江恩使用带 `label` 的 `LabeledDrawingLevel`；档位身份是数组索引 `level:<index>`（比例可编辑，标签不会因改比例失配）；旧 `params.levels: number[]` 只在开启 `legacyNumbers` 的 Fib 回撤形状迁移时按比例→颜色表转为对象，未知比例回落到调色板。

## 多空计划 `position`

- 输入两次点击：`entry`、`target`；持久槽位为 `entry / stop / target` 三个点锚点。`materialize` 按 1:2 风险收益比派生 `stop = entry.price - (target.price - entry.price) / 2`，并放在 `target` 的时间上；派生不依赖视口，Agent 创建同样成立。
- `stop` 槽位声明 `sharedWith: { time: 'target' }`，与 `target` 共用同一条竖边；物化、导入归一化、设置 patch 与拖拽通过 `syncSharedAnchors` 同步。`target.price >= entry.price` 判定 LONG，否则 SHORT。
- `constrainAnchorDrag(index, anchors)` 在拖拽后保持 stop/target 位于 entry 两侧：拖 target 时保留 target 并镜像 stop；拖 stop 或 entry 时保留 stop 并镜像 target；任一侧贴住 entry（side=0）时不翻转。
- 方向、R:R、目标/止损百分比、账户风险与数量都是几何读数，不写入 `labels`；不存在 Vela 式像素默认箱或最小宽度限制，两锚点重合时由用户撤销。
- `styleSpec` 关闭通用填充字段（`fill: false`），盈利/亏损区颜色语义来自 `params.profitColor` / `params.lossColor`，填充 alpha 在几何中合成；`pointsEditable = false` 由专用价位控件编辑锚点。

## 测量框 `date-price-range`

- 两个点锚点的持久框（两次点击），不是按住拖拽的临时标尺。
- 价格方向决定涨跌色填充与描边（`withAlpha(color, 0.12)`），文字显示价格差与百分比、`abs(round(second.index - first.index))` 根 K 线以及锚点时间戳差的自然时间跨度；`showPrice` / `showDate` 为布尔参数。
- 时间跨度明确为自然时间，不假装交易日时长；`fillHit = 'background-drag'`，`axisLabels = 'both'`。

## Fib 水平工具

- `fib-retracement`：2 锚点；`reverse=false` 时 0% 档落在第二个锚点，`reverse=true` 时落在第一个锚点。
- `fib-extension`：2 锚点，摆动 A→B，非对数 `price = A + ratio × (B − A)`；`fib-extension-trend`：3 锚点，摆动 A→B、基准 C，非对数 `price = C + ratio × (B − A)`。
- 三者 `params.logScale` 默认关闭且 `requiresLogScale: true`：实际对数 `price = base × (swingEnd / swingStart)^ratio`；仅当当前轴实际生效为对数轴时生效，非对数轴保留存储值但几何按价格差计算；非正价格在对数口径下返回 NaN 并被跳过。轴门控与设置禁用见 [Fib 档位的对数价格选项](./fib-log-scale.md)。
- 档位价格与投影统一走 `shape/levelGeometry.ts`：先用 `levelPrice` / `logarithmicLevelPrice` 求价格，再 `yOf(price)`；档位线覆盖参与锚点的逻辑索引范围（二点工具 A/B，趋势扩展 A/B/C），声明 `extend` 时扩到绘图区边缘；`priceRange` 包含全部启用档位价格与锚点价格。
- 每个工具维护完整档位梯子与默认启用集合/预设（`shape/fib.ts`），比例→颜色表是 Fib 唯一取色来源；`showRatios` / `showPrices` / `background` / `labelSide` 只影响显示，不改变档位价格。相邻启用档位按 ratio 升序生成填充带，颜色取较高档位颜色、透明度 `FIB_FILL_ALPHA = 0.06`；`fillHit = 'background'`。
- 锚点接线、0%~100% 竖线、±12px 短虚线与选中态日期价格读数见 [斐波那契锚点视觉](./fib-anchor-visuals.md)；读数格式为 `比例 (价格)` 或各自开启时的单项文本。
- 三个水平 Fib 不提供“基于对数价格”的工具外开关；江恩箱/扇/方、Fib 扇/通道/时间区等工具不提供 `logScale`（几何不是摆动区间价格插值）。

## 边界

- 不在 `constrain(anchors)` 猜测被拖把手；按把手约束用 `constrainAnchorDrag(index, anchors)`。
- 不在几何层兼容旧 `number[]` 档位；迁移只发生在存储边界。
- 不用 renderer 特判这些工具；几何全部经 `ShapeGeometry` 与 `shapeToPrimitives`。
- 不把临时标尺、交易日时长或账户货币混入当前持久化工具模型。
