/**
 * 市场轮廓（VRVP / SVP / TPO）快照计算器：复用 Core 的 CME 70% 价值区算法，
 * 同时输出每档多空主动成交拆分与 TPO 时段字母（A–Z）矩阵，供图表覆盖层与 AI Agent 统一读取。
 */
import type { KLineData } from '@/foundation/types/price.js'
import { binBarToBuckets } from './binning.js'
import { findPOCIndex } from './poc.js'
import { computeValueArea } from './valueArea.js'

/** 价格维度筹码与市场轮廓展示模式。 */
export type VolumeProfileDisplayMode = 'off' | 'vrvp' | 'svp' | 'tpo'

/** 单个价格分箱档位的体量、价值区归属与 TPO 字母串。 */
export interface MarketProfileRow {
  readonly index: number
  readonly lowPrice: number
  readonly highPrice: number
  readonly midPrice: number
  readonly totalVolume: number
  readonly upVolume: number
  readonly downVolume: number
  readonly isPoc: boolean
  readonly inValueArea: boolean
  readonly tpoLetters: string
}

/** 一次视口或交易波段的完整市场轮廓快照。 */
export interface MarketProfileSnapshot {
  readonly mode: Exclude<VolumeProfileDisplayMode, 'off'>
  readonly poc: number
  readonly vah: number
  readonly val: number
  readonly totalVolume: number
  readonly maxRowVolume: number
  readonly valueAreaPercent: number
  readonly barCount: number
  readonly rows: ReadonlyArray<MarketProfileRow>
}

const TPO_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const MIN_SPAN = 1e-9

/**
 * 计算给定 K 线切片的筹码分布与市场轮廓快照。
 *
 * @param bars 可见范围或会话窗口 K 线序列
 * @param options 模式、价格档数与价值区覆盖比例（默认 70%）
 * @returns 轮廓快照；序列为空或价格无效时返回 null
 */
export function computeMarketProfileSnapshot(
  bars: ReadonlyArray<KLineData>,
  options?: {
    readonly mode?: Exclude<VolumeProfileDisplayMode, 'off'>
    readonly rowCount?: number
    readonly valueAreaPercent?: number
  },
): MarketProfileSnapshot | null {
  const mode = options?.mode ?? 'vrvp'
  const rowCount = Math.max(8, Math.min(48, Math.round(options?.rowCount ?? 24)))
  const valueAreaPercent = Math.max(0.1, Math.min(0.95, options?.valueAreaPercent ?? 0.7))

  // SVP 取最近一个完整交易波段（最多 30 根柱），VRVP / TPO 使用传入可见窗口全量柱。
  const sourceBars = mode === 'svp' && bars.length > 30 ? bars.slice(-30) : bars
  if (sourceBars.length === 0) return null

  let minLow = Number.POSITIVE_INFINITY
  let maxHigh = Number.NEGATIVE_INFINITY
  for (const bar of sourceBars) {
    if (bar.low < minLow) minLow = bar.low
    if (bar.high > maxHigh) maxHigh = bar.high
  }
  if (!Number.isFinite(minLow) || !Number.isFinite(maxHigh)) return null

  const span = maxHigh - minLow
  const binSize = span > MIN_SPAN ? span / rowCount : Math.max(Math.abs(minLow) * 0.001, 0.01)
  const binMin = span > MIN_SPAN ? minLow : minLow - (binSize * rowCount) / 2

  const totalBuckets = new Float64Array(rowCount)
  const upBuckets = new Float64Array(rowCount)
  const downBuckets = new Float64Array(rowCount)
  const singleBarBuf = new Float64Array(rowCount)
  const tpoSets: Array<string[]> = Array.from({ length: rowCount }, () => [])

  const bracketSize = Math.max(1, Math.ceil(sourceBars.length / 26))

  for (let i = 0; i < sourceBars.length; i++) {
    const bar = sourceBars[i]!
    const rawVol = bar.volume
    const vol = typeof rawVol === 'number' && Number.isFinite(rawVol) && rawVol > 0 ? rawVol : 1
    singleBarBuf.fill(0)
    binBarToBuckets(
      { high: bar.high, low: bar.low, close: bar.close, volume: vol },
      singleBarBuf,
      binMin,
      binSize,
      rowCount,
      'proportional',
    )
    // 用收盘在高低区间的相对位置（CLV）拆分多空成交权重。
    const barSpan = bar.high - bar.low
    const buyRatio =
      barSpan > MIN_SPAN
        ? Math.max(0.15, Math.min(0.85, (bar.close - bar.low) / barSpan))
        : bar.close >= bar.open
          ? 0.68
          : 0.32
    const bracketIdx = Math.min(TPO_ALPHABET.length - 1, Math.floor(i / bracketSize))
    const letter = TPO_ALPHABET[bracketIdx]!

    for (let r = 0; r < rowCount; r++) {
      const part = singleBarBuf[r]!
      if (part <= 0) continue
      totalBuckets[r] += part
      upBuckets[r] += part * buyRatio
      downBuckets[r] += part * (1 - buyRatio)
      const rowLetters = tpoSets[r]!
      if (rowLetters.length < 18 && rowLetters.at(-1) !== letter) {
        rowLetters.push(letter)
      }
    }
  }

  const rawPocIndex = findPOCIndex(totalBuckets)
  const pocIndex = rawPocIndex < 0 ? Math.floor(rowCount / 2) : rawPocIndex
  const va = computeValueArea(totalBuckets, pocIndex, valueAreaPercent)

  let maxRowVolume = 0
  for (let r = 0; r < rowCount; r++) {
    if (totalBuckets[r]! > maxRowVolume) maxRowVolume = totalBuckets[r]!
  }

  const rows: MarketProfileRow[] = []
  for (let r = 0; r < rowCount; r++) {
    const lowPrice = binMin + r * binSize
    const highPrice = lowPrice + binSize
    rows.push({
      index: r,
      lowPrice,
      highPrice,
      midPrice: lowPrice + binSize * 0.5,
      totalVolume: totalBuckets[r]!,
      upVolume: upBuckets[r]!,
      downVolume: downBuckets[r]!,
      isPoc: r === va.pocIndex,
      inValueArea: r >= va.valIndex && r <= va.vahIndex,
      tpoLetters: tpoSets[r]!.join(''),
    })
  }

  return {
    mode,
    poc: binMin + (va.pocIndex + 0.5) * binSize,
    vah: binMin + (va.vahIndex + 1) * binSize,
    val: binMin + va.valIndex * binSize,
    totalVolume: va.totalVolume,
    maxRowVolume,
    valueAreaPercent: va.vaPercent,
    barCount: sourceBars.length,
    rows,
  }
}
