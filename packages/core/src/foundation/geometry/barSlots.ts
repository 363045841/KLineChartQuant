/**
 * 数据索引 ↔ 逻辑槽位映射：按序列周期把相邻时间差折算成占用的槽位数。
 *
 * 槽位是横轴的唯一坐标；数据索引只在读取真实行情时使用。休市、丢页产生的长间隔
 * 只留白封顶槽位，日内节奏不受影响；无缺口序列的槽位与数据索引恒等，因此既有
 * 投影逐像素不变。映射按数据快照与槽位上限缓存在 WeakMap 上。
 */

import { resolveSeriesInterval } from '../time/impl/cadence.js'

/** 日线及以上的缺口不留白：日线序列本来就跳过周末，按索引绘制是图表惯例。 */
const DAILY_INTERVAL_MS = 86_400_000

/** 单次缺口最多占用的槽位数；1 表示隐藏空档，与 TradingView 默认行为一致。 */
export const MAX_GAP_SLOTS = 1

/** 显示空档时单次缺口占用的槽位数：缺口两侧各占一槽，中间留出一根空槽。 */
export const VISIBLE_GAP_SLOTS = 2

/** 数据索引 ↔ 逻辑槽位契约。 */
export interface BarSlots {
  /** 本映射使用的单次缺口槽位上限；1 表示隐藏空档。 */
  readonly maxGapSlots: number
  /** 最后一根真实行情所在的槽位；没有数据时为 -1，对应一槽一根。 */
  readonly lastSlot: number
  /** 数据索引 → 槽位；越界索引按一槽一根向两端延续。 */
  slotOfIndex(index: number): number
  /** 连续槽位 → 连续数据索引；缺口内按两侧真实 bar 线性插值。 */
  indexAtSlot(slot: number): number
  /** 不晚于该槽位的最后一根真实 bar 索引；缺口落在左侧那根。 */
  indexAtOrBeforeSlot(slot: number): number
  /** 不早于该槽位的第一根真实 bar 索引；缺口落在右侧那根。 */
  indexAtOrAfterSlot(slot: number): number
  /** 最近的真实 bar 索引；缺口区吸附到两侧 bar，越界按一槽一根延续。 */
  nearestIndexAtSlot(slot: number): number
}

/** 每根 bar 的累计槽位与常规槽距。 */
export interface BarSlotPrefix {
  readonly prefix: ReadonlyArray<number>
  readonly interval: number
}

/** 前缀和缓存；按首尾时间与长度失效，同一数据修订按槽位上限分别缓存。 */
interface CachedBarSlotPrefixes {
  readonly first: number | undefined
  readonly last: number | undefined
  readonly length: number
  readonly byLimit: Map<number, BarSlotPrefix>
}

/** 单次缺口槽位上限至少为一槽；非有限输入回落到隐藏空档。 */
function normalizeGapLimit(maxGapSlots: number): number {
  return Number.isFinite(maxGapSlots)
    ? Math.max(MAX_GAP_SLOTS, Math.floor(maxGapSlots))
    : MAX_GAP_SLOTS
}

/** 前缀和缓存入口；键为行情序列，同一数据修订内按槽位上限分别存放。 */
const prefixBySeries = new WeakMap<
  ReadonlyArray<{ timestamp: number }>,
  CachedBarSlotPrefixes
>()

/** 读取当前数据修订的缓存条目；首尾时间或长度变化时整体重建。 */
function readPrefixCache(
  data: ReadonlyArray<{ timestamp: number }>,
): CachedBarSlotPrefixes {
  const first = data[0]?.timestamp
  const last = data[data.length - 1]?.timestamp
  const cached = prefixBySeries.get(data)
  if (
    cached !== undefined &&
    cached.first === first &&
    cached.last === last &&
    cached.length === data.length
  )
    return cached
  const created: CachedBarSlotPrefixes = {
    first,
    last,
    length: data.length,
    byLimit: new Map<number, BarSlotPrefix>(),
  }
  prefixBySeries.set(data, created)
  return created
}

/** 累计槽位前缀和；间隔不超过一个周期的相邻 bar 只占一槽。 */
function buildPrefix(
  data: ReadonlyArray<{ timestamp: number }>,
  interval: number,
  maxGapSlots: number,
): ReadonlyArray<number> {
  const prefix: number[] = new Array<number>(data.length)
  if (data.length === 0) return prefix
  prefix[0] = 0
  for (let index = 1; index < data.length; index += 1) {
    const diff = data[index]!.timestamp - data[index - 1]!.timestamp
    // 日线及以上的周期不按缺口留白：周末与节假日缺口是序列常态，留白只会让图变空。
    const occupied =
      interval > 0 && diff > 0 && interval < DAILY_INTERVAL_MS
        ? Math.min(maxGapSlots, Math.max(1, Math.round(diff / interval)))
        : 1
    prefix[index] = prefix[index - 1]! + occupied
  }
  return prefix
}

/**
 * 读取序列的槽位前缀和与常规槽距。
 *
 * @param data 行情序列（按时间升序）
 * @param maxGapSlots 单次缺口最多占用的槽位；默认隐藏空档，同一数据可分别缓存多个上限
 * @returns 前缀和与槽距；同一数据修订、同一上限的多帧查询共享同一个实例
 */
export function resolveBarSlotPrefix(
  data: ReadonlyArray<{ timestamp: number }>,
  maxGapSlots: number = MAX_GAP_SLOTS,
): BarSlotPrefix {
  const limit = normalizeGapLimit(maxGapSlots)
  const cache = readPrefixCache(data)
  const cached = cache.byLimit.get(limit)
  if (cached !== undefined) return cached
  const interval = resolveSeriesInterval(data)
  const value = Object.freeze({ prefix: buildPrefix(data, interval, limit), interval })
  cache.byLimit.set(limit, value)
  return value
}

/**
 * 构造恒等映射。
 *
 * @param length 数据根数
 * @returns 槽位与数据索引一一对应的映射；分时视图的横轴由交易槽位几何给出，不参与折算
 */
export function createIdentityBarSlots(length: number): BarSlots {
  const identity = (value: number): number => (Number.isFinite(value) ? value : Number.NaN)
  return Object.freeze({
    maxGapSlots: MAX_GAP_SLOTS,
    lastSlot: length - 1,
    slotOfIndex: identity,
    indexAtSlot: identity,
    indexAtOrBeforeSlot: (slot: number) => Math.floor(identity(slot)),
    indexAtOrAfterSlot: (slot: number) => Math.ceil(identity(slot)),
    nearestIndexAtSlot: (slot: number) => Math.round(identity(slot)),
  })
}

/** 由每根 bar 的累计槽位构造映射；越界索引按一槽一根延续。 */
function createBarSlots(prefix: ReadonlyArray<number>, maxGapSlots: number): BarSlots {
  const count = prefix.length
  const lastSlot = count === 0 ? -1 : prefix[count - 1]!

  /** 数据索引 → 槽位；分数索引按所在区间线性插值。 */
  function slotOfIndex(index: number): number {
    if (!Number.isFinite(index)) return Number.NaN
    if (count === 0 || index <= 0) return index
    const last = count - 1
    if (index >= last) return lastSlot + (index - last)
    const lower = Math.floor(index)
    const fraction = index - lower
    if (fraction === 0) return prefix[lower]!
    return prefix[lower]! + fraction * (prefix[lower + 1]! - prefix[lower]!)
  }

  /** 连续槽位 → 连续数据索引；缺口内线性插值，两端按一槽一根延续。 */
  function indexAtSlot(slot: number): number {
    if (!Number.isFinite(slot)) return Number.NaN
    if (count === 0 || slot <= 0) return slot
    const last = count - 1
    if (slot >= lastSlot) return last + (slot - lastSlot)
    let low = 0
    let high = last
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (prefix[middle]! <= slot) low = middle
      else high = middle - 1
    }
    const base = prefix[low]!
    return low + (slot - base) / (prefix[low + 1]! - base)
  }

  return Object.freeze({
    maxGapSlots,
    lastSlot,
    slotOfIndex,
    indexAtSlot,
    indexAtOrBeforeSlot: (slot: number) => Math.floor(indexAtSlot(slot)),
    indexAtOrAfterSlot: (slot: number) => Math.ceil(indexAtSlot(slot)),
    nearestIndexAtSlot: (slot: number) => {
      if (!Number.isFinite(slot)) return Number.NaN
      if (count === 0 || slot <= 0) return Math.round(slot)
      const last = count - 1
      if (slot >= lastSlot) return Math.round(last + (slot - lastSlot))
      return Math.round(indexAtSlot(slot))
    },
  })
}

/** 映射实例缓存；按首尾时间与长度失效，同一数据修订按槽位上限分别缓存。 */
interface CachedBarSlots {
  readonly first: number | undefined
  readonly last: number | undefined
  readonly length: number
  readonly byLimit: Map<number, BarSlots>
}

const slotsBySeries = new WeakMap<
  ReadonlyArray<{ timestamp: number }>,
  CachedBarSlots
>()

/** 读取当前数据修订的槽位缓存条目；首尾时间或长度变化时整体重建。 */
function readSlotsCache(
  data: ReadonlyArray<{ timestamp: number }>,
): CachedBarSlots {
  const first = data[0]?.timestamp
  const last = data[data.length - 1]?.timestamp
  const cached = slotsBySeries.get(data)
  if (
    cached !== undefined &&
    cached.first === first &&
    cached.last === last &&
    cached.length === data.length
  )
    return cached
  const created: CachedBarSlots = {
    first,
    last,
    length: data.length,
    byLimit: new Map<number, BarSlots>(),
  }
  slotsBySeries.set(data, created)
  return created
}

/**
 * 读取序列的索引 ↔ 槽位映射。
 *
 * @param data 行情序列（按时间升序）
 * @param maxGapSlots 单次缺口最多占用的槽位；默认隐藏空档
 * @returns 只读映射；同一数据修订、同一上限的多帧查询共享同一个实例
 */
export function resolveBarSlots(
  data: ReadonlyArray<{ timestamp: number }>,
  maxGapSlots: number = MAX_GAP_SLOTS,
): BarSlots {
  const limit = normalizeGapLimit(maxGapSlots)
  const cache = readSlotsCache(data)
  const cached = cache.byLimit.get(limit)
  if (cached !== undefined) return cached
  const slots = createBarSlots(resolveBarSlotPrefix(data, limit).prefix, limit)
  cache.byLimit.set(limit, slots)
  return slots
}
