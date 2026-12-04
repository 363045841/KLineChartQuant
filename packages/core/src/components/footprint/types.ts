/**
 * 足迹展示契约：数据侧已按价格档位聚合，这里只描述渲染所需的最小字段。
 *
 * 柱以实际 K 线开盘时间寻址；bid/ask 已是当前展示口径（成交量或成交额），
 * 不平衡标记固定由成交量判定并在数据投影阶段算好。
 */
import type { FootprintMetric } from '../../data/footprint/types.js'

/** 足迹作为主序列显示模式的唯一身份。 */
export const FOOTPRINT_SHAPE = 'footprint'

/** 足迹数值口径：成交量（base asset）或成交额（价 × 量，quote asset）。 */
export const FOOTPRINT_METRICS = {
  Volume: 'volume',
  Turnover: 'turnover',
} as const satisfies Readonly<Record<string, FootprintMetric>>
export type { FootprintMetric }
export const FOOTPRINT_METRIC_OPTIONS = [
  { value: FOOTPRINT_METRICS.Volume, label: '成交量' },
  { value: FOOTPRINT_METRICS.Turnover, label: '成交额' },
]
/** 分行方式；自动模式使用已收盘 K 线决定整个序列的统一价格网格。 */
export const FOOTPRINT_ROW_MODES = {
  Fixed: 'fixed',
  AverageRange: 'averageRange',
  ATR: 'atr',
} as const
export type FootprintRowMode = (typeof FOOTPRINT_ROW_MODES)[keyof typeof FOOTPRINT_ROW_MODES]
export const FOOTPRINT_ROW_MODE_OPTIONS = [
  { value: FOOTPRINT_ROW_MODES.AverageRange, label: '平均振幅' },
  { value: FOOTPRINT_ROW_MODES.ATR, label: 'ATR' },
  { value: FOOTPRINT_ROW_MODES.Fixed, label: '固定跳数' },
]
export const FOOTPRINT_DEFAULT_PARAMS = {
  rowMode: FOOTPRINT_ROW_MODES.AverageRange,
  rowPeriod: 20,
  targetRows: 10,
  ticksPerRow: 300,
  imbalanceRatio: 3,
  metric: FOOTPRINT_METRICS.Turnover,
} as const

export interface FootprintParams {
  /** 未指定分行方式时，显式 ticksPerRow 仍表示固定跳数。 */
  readonly rowMode?: FootprintRowMode
  readonly rowPeriod?: number
  readonly targetRows?: number
  readonly ticksPerRow: number
  readonly imbalanceRatio: number
  readonly metric: FootprintMetric
}
/** 文本模式只影响展示，不参与数据聚合。 */
export const FOOTPRINT_TEXT_MODES = {
  Volume: 'volume',
  Delta: 'delta',
  BidAsk: 'bidAsk',
} as const
export type FootprintTextMode = (typeof FOOTPRINT_TEXT_MODES)[keyof typeof FOOTPRINT_TEXT_MODES]
export const FOOTPRINT_TEXT_OPTIONS = [
  { value: FOOTPRINT_TEXT_MODES.Volume, label: 'Volume' },
  { value: FOOTPRINT_TEXT_MODES.Delta, label: 'Delta' },
  { value: FOOTPRINT_TEXT_MODES.BidAsk, label: 'Bid Ask' },
]

/** 渲染用价格档位；bid/ask 的单位由当前 metric 决定。 */
export interface FootprintCell {
  readonly price: string
  readonly bid: string
  readonly ask: string
  /** 本档主动卖量相对上一档主动买量构成对角不平衡；固定按成交量判定。 */
  readonly bidImbalance: boolean
  /** 本档主动买量相对下一档主动卖量构成对角不平衡；固定按成交量判定。 */
  readonly askImbalance: boolean
}

/** 渲染用足迹柱；只保留绘制和文字所需的字段。 */
export interface FootprintBar {
  readonly timestamp: number
  readonly cells: ReadonlyArray<FootprintCell>
  /** 当前展示口径下的买卖差（ask − bid）。 */
  readonly delta: string
}

/** 与图表 K 线对齐的足迹序列；未覆盖的 bar 为 undefined。 */
export interface FootprintSeries {
  readonly rowSize: string
  readonly bars: ReadonlyArray<FootprintBar | undefined>
}

export interface FootprintRenderState {
  readonly textMode: FootprintTextMode
  readonly series: FootprintSeries
}
