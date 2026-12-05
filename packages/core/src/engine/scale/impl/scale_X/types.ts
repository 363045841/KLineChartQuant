/** 横向标尺契约（scaleX）：策略、输入与所有消费者共享的不可变横向几何投影。 */

import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { TimeShareRange } from '../../../../data/provider/types.js'
import type { BarSlots } from '../../../../foundation/geometry/barSlots.js'
import type { SlotGrid } from '../../../../foundation/geometry/slotGrid.js'
import type { TimeShareGeometry } from '../../../../foundation/plugin/index.js'
import type { ChartDataView } from '../../../../foundation/types/chartView.js'
import type { ChartSeriesDatum } from '../../../../foundation/types/price.js'
import type { MarketSessionConfig } from '../../../../foundation/utils/sessionTimeLabels.js'
import type { ViewCapabilities } from '../../../chartModel/index.js'

export interface ScaleXInput {
  view: ChartDataView
  width: number
  dpr: number
  kWidth: number
  /** 实体间距系数；只参与 K 线与对比视图的槽距，分时视图忽略。 */
  kGapRatio: number
  /** 单次缺口最多占用的槽位；1 隐藏空档，2 显示空档。 */
  maxGapSlots: number
  sessionSlotWidth: number | null
  data: ReadonlyArray<ChartSeriesDatum>
  dataLength: number
  marketSession: MarketSessionConfig | null
  timeShareRange: TimeShareRange | null
  scroll: number
}

export interface ScaleXSnapshot {
  view: ChartDataView
  ready: boolean
  grid: SlotGrid
  /** 数据索引 ↔ 逻辑槽位映射；缺口按封顶槽位占位，无缺口时恒等。 */
  slots: BarSlots
  scroll: number
  domOffset: number
  /** 当前几何允许的逻辑滚动区间，导航与缩放共用。 */
  scrollBounds: { min: number; max: number }
  domScroll: number
  contentWidth: number
  seriesWidth: number
  viewportWidth: number
  kWidth: number
  kGap: number
  kWidthPx: number
  range: { start: number; end: number }
  slotRange: { start: number; end: number }
  centers: number[]
  positions: number[]
  timeShareGeometry: TimeShareGeometry | null
  capabilities: Readonly<ViewCapabilities>
  hoverKind: 'candle' | 'point'
  /** 主序列是否携带 OHLC；分时只有价格点，不参与价格极值与倒计时派生。 */
  hasPriceSeries: boolean
  /** 数据索引与坐标转换由当前策略提供，空白槽位不伪造行情。 */
  worldAtIndex: (index: number) => number | null
  indexAtWorld: (world: number) => number | null
}

export interface ScaleXStrategy {
  requiresMarketSession: boolean
  capabilities: Readonly<ViewCapabilities>
  project: (input: ScaleXInput) => ScaleXSnapshot
  zoomInput: (input: ScaleXInput, delta: number, kWidth: number) => ScaleXInput
  navigate: (snapshot: ScaleXSnapshot, requested: number) => number
  /** 最新端位置；没有“最新端”语义的固定视图返回 null。 */
  latest: (snapshot: ScaleXSnapshot) => number | null
}
