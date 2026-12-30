# 轴标签系统

轴标签模块位于 `packages/core/src/engine/axisLabels/`，负责值轴、时间轴上全部标签的收集、文本解析、布局与绘制。刻度、指标输出、参考线、最新价、十字线、绘图锚点与时间轴标签共用同一条链路；标签只表达语义，行为由标签形态与列几何唯一决定。

## 契约

`foundation/types/axisLabel.ts`：

```ts
interface ValueAxisLabel {
  kind: 'value'
  axisId: string
  value: number          // 轴值域：价格或百分比，量纲由所属轴的 scale type 决定
  format?: Format        // 逐输出格式覆盖
  background?: string    // 缺省为纯文字刻度；存在时绘制底色块
  note?: string          // 第二行附注（当前为最新价倒计时）
}

interface TimeAxisLabel {
  kind: 'time'
  index: number          // 连续逻辑槽位
  text: string           // 已按周期与市场时段格式化的时间文本
  background?: string    // 缺省为纯文字刻度；存在时绘制底色块
  bold?: boolean         // 年界主刻度加粗
}
```

标签没有来源、角色或相位字段：

- 是否占据底色块只由 `background !== undefined` 决定；
- 是否参与避让只由是否占据底色块决定，不区分最新价、十字线、指标或绘图；
- 目标轴归属只由 `axisId`（值轴）或唯一时间轴（`AxisLabelsFrame.times()`）决定。

`engine/axisLabels/types.ts` 提供投影与列几何：`ValueAxisProjection`（`yFor` / `textFor`）、`ValueAxisColumn`（内容区边界、列宽、列偏移、调色板）、`TimeAxisProjection`（`xFor`）、`TimeAxisColumn`（宽度、高度、调色板）与 `AxisLabelsFrame`（`values(axisId)` 按轴分桶、`times()` 整帧唯一）。

## 收集

`collectAxisLabels(valueInputs, timeInput)`：

- 值轴每个 Pane 一份 `ValueAxisLabelInput`，包含 Pane、轴规格、本帧刻度、数据与数据视图、可见范围、指标状态、十字线纵坐标、绘图标签、倒计时与已解析主题色；目标轴必须存在于所属 Pane 轴列表，否则抛错，不转投其他轴。
- 时间轴整帧一份 `TimeAxisLabelInput`，包含周期、数据、数据视图、市场时段、时间格式化器、帧级 `timeTicks`、五日分时几何、轴宽、坐标换算与 `logicalToTime` 回调、十字线索引、绘图标签与主题色。
- 值标签来源固定顺序：刻度 → 指标输出/参考线 → 十字线 → 最新价（仅 K 线视图）→ 绘图标签；时间标签顺序：刻度时序标签（五日交易日标签或市场时段标签，K 线消费 `timeTicks`）→ 绘图标签 → 十字线时间签。
- 主题色由 `ChartRenderer` 每帧解析一次并传入各输入，来源不各自读取主题。

## 管线

严格四段，每段一份结果：

1. **收集**：产出 `AxisLabel`（语义值 / 槽位 / 文本）。
2. **解析与测量**：`resolveValueLabelLines` 统一格式化文本，`measureAxisLabels` 用同一份文本行估算轴宽。
3. **布局**：`layoutValueAxisLabels` / `layoutTimeAxisLabels` 对整列完整标签集执行一次，产出 `PlacedAxisLabel`（已定位的底色块与文字，含颜色与透明度）。
4. **绘制**：`paintAxisLabels(ctx, placed, dpr)` 只做物理像素对齐并提交绘制原语，不触发布局。

## 避让与几何

标签分两种形态，按视觉形态处理：

- **纯文字刻度**（无底色）：保留真实锚点；值轴按锚点排序绘制、可被底色块覆盖；时间轴刻度保留画布两端留白过滤。
- **底色块**（有底色）：全部进入同一个 1D 约束求解器，不区分最新价、十字线、指标输出或绘图。

求解器按锚点顺序最小化相对真实锚点的位移：值轴沿纵向、时间轴沿横向；相邻底色块中心间距不小于两者半径之和；用统一偏移坐标系把非重叠约束化为单调约束，再做有界保序最小二乘（PAVA）并夹在列可用范围内；边界夹紧不把多个标签塌缩到同一点；可用范围装不下全部底色块时，保留离中线最近且能放下的标签，其余确定性隐藏。

值轴底色块铺满列宽并带上下/行间内边距；时间轴底色块按文本宽度加左右内边距并夹在可视宽内。文字色由列调色板决定：纯文字取 `text`，底色块内文字取 `onBackground`；附注行只降低不透明度。

## 画布与不变量

- 值轴与时间轴各自只有一张基础轴画布，每帧由 `ChartRenderer.paintAxisSurfaces` / `renderXAxis` 统一清空并重画；区间带铺在标签底层，绘制顺序不依赖标签来源。
- 轴宽估算只读本帧完整标签集，每轴一个宽度值；`estimateAxisWidths` 只把逐轴宽度汇总为两侧轴带与列宽。
- 不保留跨帧标签状态：标签每帧全量重建，与更新级别、图层可见性无关。
- 绘图标签在构造收集输入时合并正式投影与会话投影（`resolveDrawingLabels`）；拖动中的图元标签来自会话投影，轴标签跟随锚点而不是停在拖动前位置。
- 绘图标签只在选中时出现；指标输出标签的取值窗口与 Plot 绘制共用本帧可见窗口。
