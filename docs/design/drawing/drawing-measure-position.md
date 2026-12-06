# 测量、多空计划与 Fib 扩展：契约决策

## 目的

P0 的三类工具直接服务交易决策：量价格/时间、规划风险收益、投影目标位。本文记录它们对现有绘图契约的扩展，以及刻意不做的隐式行为。

## 参数能力

`ParamField` 从只有 `levelList` 扩展为：

- `levelList`：ratio / color / enabled / label；`ratioEditable` 决定比例是否可改。
- `number`：min / max / step。
- `boolean`。

设置面板统一渲染这三种字段；`DrawingDocument` 在创建、更新时用 `parse` 严格校验参数，只在导入/hydration 边界用 `migrate` 迁移历史形状，保证文档里只存在完整参数。Agent `drawings_write` 同样读写 `params`，并在同一 patch 中先解析参数、再校验标签，避免标签按旧档位被误拒。

## 档位模型

`shape/levels.ts` 是江恩与斐波那契共用的档位 codec：

- 新数据写 `DrawingLevel[]`；
- 旧 `params.levels: number[]` 在文档边界迁移为 level 对象；
- Fib 的比例是 `level:${ratio}` 标签身份，P0 在设置面板中把比例设为只读，避免改比例导致标签失配；
- 回撤的旧档位迁移使用统一默认描边色，保持既有单色外观。

## 多空计划

- 2 次点击：`entry`、`target`；第二次点击同时决定方向与目标。
- `inputs` 是 `[point, point]`；`slots` 是 `[point, point, point]`。`materialize` 按 1:2 风险收益比在价格空间派生 `stop = entry - (target - entry) / 2`，并放到 target 时间上；派生不依赖视口，Agent 创建同样成立。
- 持久 stop 与 target 共用同一条竖边：stop 槽位声明 `sharedWith: { time: 'target' }`，创建/导入在物化与归一化边界同步，拖拽在 `DragHandler` 同步；拖任意一方都改同一条边。箱体横向范围因此只由 entry ↔ target 决定。
- target 决定 LONG/SHORT；`constrainAnchorDrag(index, anchors)` 在拖拽后保持 stop/target 位于 entry 两侧：
  - 拖 target：保留 target，镜像 stop；
  - 拖 stop 或 entry：保留 stop，镜像 target。
- 方向、R:R、目标/止损百分比、账户风险与数量都是几何读数，不进入 labels。
- 不复刻 Vela 的像素默认箱与最小宽度：文档层没有视口，两锚点重合时由用户自行撤销。

## 测量框

- 2 锚点持久框，不伪装 TradingView 式的按住拖拽临时标尺。
- 价格方向决定绿/红填充与边框；文字显示价格差、百分比、K 线数和自然时间跨度。
- 时间跨度按时间戳差计算，明确是自然时间，不假装交易日时长；交易日时长需要市场日历，属于后续能力。
- `showPrice` / `showDate` 是布尔参数。

## Fib 扩展

- `fib-extension`：2 锚点，档位价格在 Pane 的价格空间内按 A → B 插值（线性轴 `A + ratio × (B - A)`，对数轴 `A × (B / A)^ratio`）。
- `fib-extension-trend`：3 锚点，档位从 C 起算（线性轴 `C + ratio × (B - A)`，对数轴 `C × (B / A)^ratio`）。
- 三者共用 `shape/levelGeometry.ts`：档位价格先在价格空间内插值，再统一 `yOf(price)`；档位线覆盖参与锚点的时间范围（二点扩展为 A/B，趋势扩展为 A/B/C），不向右无限延伸。
- 默认档位共用 `shape/fib.ts` 的比例→颜色表；回撤不再单色，趋势扩展的 1.618 / 2.618 与二点扩展对齐。旧 `number[]` 迁移也按比例取色，未知比例才回落到调色板。
- `priceRange` 包含所有启用档位的投影价格，自动缩放不会漏掉目标位；对数轴上非有限的档位价直接跳过，不并入范围。

## 不做的事

- 不在 `constrain(anchors)` 里猜“被拖的是哪个把手”；新增 `constrainAnchorDrag(index, anchors)`。
- 不在几何层兼容旧 `number[]` 档位；迁移只在文档边界发生。
- 不用 renderer 特判这些工具；全部几何走 `ShapeGeometry`。
- 不把临时标尺、交易日时长或账户货币混进 P0。
