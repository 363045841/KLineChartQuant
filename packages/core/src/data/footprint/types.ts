/**
 * 足迹数据契约：后端按「bar × 价格档位 × 主动方向」聚合成交，前端只消费聚合结果。
 *
 * 区间始终是左闭右开；价格档位宽度 `rowSize` 由图表根据 K 线振幅与 tickSize 推导，
 * 后端按同一宽度分桶。成交量与成交额同时返回，切换展示口径不需要重新请求。
 */
import type { InstrumentDescriptor } from '../provider/types.js'

/** 足迹数值口径：成交量（base asset）或成交额（价 × 量）。 */
export type FootprintMetric = 'volume' | 'turnover'

/** 一根 bar 的时间区间；由图表按自己的 bar 边界给出。 */
export interface FootprintRange {
  readonly from: number
  readonly to: number
}

/** 单个价格档位的聚合结果；tier 是价格档位索引，price = tier × rowSize。 */
export interface FootprintCell {
  readonly tier: number
  readonly price: string
  /** 主动卖成交量；不平衡固定按成交量判定。 */
  readonly bid: string
  /** 主动买成交量；不平衡固定按成交量判定。 */
  readonly ask: string
  /** 主动卖成交额。 */
  readonly bidTurnover: string
  /** 主动买成交额。 */
  readonly askTurnover: string
}

/** 一根 bar 的足迹聚合；cells 按价格档位升序。 */
export interface FootprintBar {
  readonly timestamp: number
  readonly from: number
  readonly to: number
  readonly cells: ReadonlyArray<FootprintCell>
}

/** 一次区间查询的结果。 */
export interface FootprintSeries {
  readonly rowSize: string
  readonly volumeUnit: string
  readonly applied: FootprintRange
  readonly bars: ReadonlyArray<FootprintBar>
}

/** Provider 侧的足迹查询；ranges 由调用方按 bar 边界切好。 */
export interface FootprintQuery {
  readonly instrument: InstrumentDescriptor
  readonly ranges: ReadonlyArray<FootprintRange>
  readonly rowSize: string
  readonly signal: AbortSignal
}

/** 数据源能力：只有声明 history 的品种才允许进入足迹。 */
export interface FootprintCapability {
  readonly history: boolean
  readonly live: boolean
}

/** 足迹数据源；历史按区间取桶，当前 bar 由图表对同一入口轮询刷新。 */
export interface FootprintDataSource {
  fetch(query: FootprintQuery): Promise<FootprintSeries>
}

/** 足迹缓存快照：bars 以 bar 起始时间为键，revision 随内容变化递增。 */
export interface FootprintSnapshot {
  readonly revision: number
  readonly bars: ReadonlyMap<number, FootprintBar>
}
