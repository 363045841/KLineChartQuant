/**
 * 序列常规槽距：相邻时间差中出现次数最多的正值。
 *
 * 休市、节假日只会产生更大的间隔，按出现次数统计不会被单个长假拉长；
 * 并列时取较小值，让「少量 K 线跨过周末」仍得到日内节奏。
 *
 * 时间投影与槽位映射共用这一份统计，避免两处各算一次。
 */

/** 槽距缓存；按首尾时间与长度失效，避免每次重绘重新统计。 */
interface SeriesCadence {
  readonly first: number | undefined
  readonly last: number | undefined
  readonly length: number
  readonly interval: number
}

const cadenceBySeries = new WeakMap<ReadonlyArray<{ timestamp: number }>, SeriesCadence>()

/** 出现次数最多的相邻间隔；没有可比样本时返回 0。 */
function typicalInterval(data: ReadonlyArray<{ timestamp: number }>): number {
  if (data.length < 2) return 0
  const counts = new Map<number, number>()
  for (let index = 1; index < data.length; index += 1) {
    const diff = data[index]!.timestamp - data[index - 1]!.timestamp
    if (diff > 0) counts.set(diff, (counts.get(diff) ?? 0) + 1)
  }
  let interval = 0
  let occurrences = 0
  for (const [diff, count] of counts) {
    if (count > occurrences || (count === occurrences && diff < interval)) {
      interval = diff
      occurrences = count
    }
  }
  return interval
}

/**
 * 读取序列的常规槽距（毫秒）；0 表示无法统计。
 *
 * @param data 行情序列（按时间升序）
 * @returns 出现次数最多的相邻间隔
 */
export function resolveSeriesInterval(data: ReadonlyArray<{ timestamp: number }>): number {
  const first = data[0]?.timestamp
  const last = data[data.length - 1]?.timestamp
  const cached = cadenceBySeries.get(data)
  if (
    cached !== undefined &&
    cached.first === first &&
    cached.last === last &&
    cached.length === data.length
  )
    return cached.interval
  const interval = typicalInterval(data)
  cadenceBySeries.set(data, { first, last, length: data.length, interval })
  return interval
}
