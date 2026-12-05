/**
 * 单帧图表坐标契约：时间是事实，槽位、数据索引、像素与 Pane 价格都是当前视图的投影。
 *
 * 槽位（slot）是横轴的连续坐标，缺口按当前上限占位；数据索引（index）只用于读取
 * 真实行情。无缺口时两者恒等，开「显示空档」后必须按语义选择，不能互相顶替。
 *
 * 时间轴、绘图投影、命中与拖拽共享同一个实现；数据两端按常规槽距外推。
 * 时间与槽位的换算来自 `TimeProjection`，本契约只补充索引、像素与价格投影。
 */
import type { TimeProjection } from '../time/types.js'

export interface FrameCoordinates extends TimeProjection {
  /** 本帧序列的常规槽距（毫秒）；0 表示无法统计。 */
  readonly seriesInterval: number
  /** 数据索引 → 连续槽位；越界索引按一槽一根延续。 */
  slotOfIndex(index: number): number
  /** 连续槽位 → 连续数据索引；缺口内按两侧真实 bar 线性插值。 */
  indexAtSlot(slot: number): number
  /** 连续槽位 → 最近真实 bar 的数据索引；缺口区吸附两侧。 */
  nearestIndexAtSlot(slot: number): number
  /** 数据索引 → Pane 局部横坐标；按封存中心点插值，越界按槽位网格外推。 */
  indexToX(index: number): number | null
  /** 连续槽位 → Pane 局部横坐标；缺口留白按槽位网格生效。 */
  slotToX(slot: number): number | null
  /** Pane 局部横坐标 → 连续数据索引。 */
  xToIndex(x: number): number | null
  /** Pane 局部横坐标 → 连续槽位；指针吸附时由调用方取整。 */
  xToSlot(x: number): number | null
  /** 价格映射为 Pane 局部纵坐标，遵循当前价格轴类型。 */
  priceToY(price: number): number | null
  /** Pane 局部纵坐标反算为价格。 */
  yToPrice(price: number): number | null
}
