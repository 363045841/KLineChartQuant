/**
 * 足迹投影：把后端按档位聚合的数据对齐到图表 K 线，并生成渲染契约。
 *
 * 这里只做对齐、口径选择和展示级不平衡判定；不重新聚合成交、不改数据事实。
 */
import type {
  FootprintBar as WireBar,
  FootprintMetric,
  FootprintSnapshot,
} from '@/data/footprint/types.js'
import type {
  FootprintBar,
  FootprintCell,
  FootprintRenderState,
  FootprintTextMode,
} from '../types.js'
import type { KLineData } from '@/foundation/types/price.js'

/** 投影依赖；snapshot 是数据层唯一事实，data 是图表当前 K 线。 */
export interface FootprintProjectionInput {
  readonly data: ReadonlyArray<KLineData>
  readonly snapshot: FootprintSnapshot
  readonly rowSize: string
  readonly metric: FootprintMetric
  readonly textMode: FootprintTextMode
  readonly imbalanceRatio: number
}

/** 生成与图表 K 线等长的渲染序列；未覆盖的 bar 为 undefined。 */
export function projectFootprint(input: FootprintProjectionInput): FootprintRenderState {
  const bars = input.data.map((bar) => projectBar(input.snapshot.bars.get(bar.timestamp), input))
  return { textMode: input.textMode, series: { rowSize: input.rowSize, bars } }
}

/** 单根 bar 投影；档位顺序由后端保证升序。 */
function projectBar(
  wire: WireBar | undefined,
  input: FootprintProjectionInput,
): FootprintBar | undefined {
  if (wire === undefined) return undefined
  const volumes = new Map<number, { bid: number; ask: number }>()
  for (const cell of wire.cells) {
    volumes.set(Number(cell.tier), { bid: Number(cell.bid), ask: Number(cell.ask) })
  }
  const turnover = input.metric === 'turnover'
  let bidTotal = 0
  let askTotal = 0
  const cells: FootprintCell[] = wire.cells.map((cell) => {
    const tier = Number(cell.tier)
    const bidVolume = Number(cell.bid)
    const askVolume = Number(cell.ask)
    const lower = volumes.get(tier - 1)?.bid ?? 0
    const upper = volumes.get(tier + 1)?.ask ?? 0
    bidTotal += turnover ? Number(cell.bidTurnover) : bidVolume
    askTotal += turnover ? Number(cell.askTurnover) : askVolume
    return {
      price: cell.price,
      bid: turnover ? cell.bidTurnover : cell.bid,
      ask: turnover ? cell.askTurnover : cell.ask,
      askImbalance: lower > 0 && askVolume >= lower * input.imbalanceRatio,
      bidImbalance: upper > 0 && bidVolume >= upper * input.imbalanceRatio,
    }
  })
  return { timestamp: wire.timestamp, cells, delta: formatDelta(askTotal - bidTotal) }
}

/** 差值只用于列脚展示；保留 8 位小数并去掉浮点尾噪。 */
function formatDelta(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  return String(Number(value.toFixed(8)))
}
