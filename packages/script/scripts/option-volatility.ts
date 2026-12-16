/**
 * 期权波动与持仓结构（副图）：近月平值 IV、30 天常数 IV、近月 P/C 持仓比。
 *
 * 三个量来自宿主预取的 `option` 快照：metrics 提供近月 ATM IV 与 P/C，
 * ivHistory 提供 30 天常数到期的历史回填 IV。两个 IV 是不同期限口径，
 * 分开画两条线，不合并；P/C 是比值，按 ×100 画在百分比轴上，图例写明。
 * 没有映射或取不到数据时画空，不报错。
 */
/** 只画最近多少天的实时快照；更早的不画。 */
const RECENT_DAYS = 30
/** 历史回填 IV 的时间跨度上限。 */
const VOL_HISTORY_DAYS = 400
const DAY_MS = 86_400_000

/** 本次快照的指标行；没有期权能力或没有数据时为空数组。 */
function metricsRows(): readonly OptionMetricsRow[] {
  return option === null ? [] : option.metrics
}

/** 本文用到的历史回填行；没有期权能力时为空数组。 */
function ivHistoryRows(): readonly OptionIvHistoryRow[] {
  return option === null ? [] : option.ivHistory
}

let cachedStamp = -1
let cachedRows: readonly OptionMetricsRow[] = []

/** 取本次运行的快照行；快照身份不变时复用，避免逐 bar 重建。 */
function rows(): readonly OptionMetricsRow[] {
  const list = metricsRows()
  const latest = list.length === 0 ? null : list[list.length - 1]!
  const stamp = latest === null ? -1 : latest.capturedAt
  if (stamp !== cachedStamp) {
    cachedStamp = stamp
    cachedRows = list
  }
  return cachedRows
}

/** 二分查找采集时刻严格早于 limit 的最近一行。 */
function rowAt(levels: readonly OptionMetricsRow[], limit: number): OptionMetricsRow | null {
  let low = 0
  let high = levels.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    const sample = levels[middle]
    if (sample !== undefined && sample.capturedAt < limit) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return found < 0 ? null : (levels[found] ?? null)
}

/** 历史回填行按 UTC 日期换算成当天 00:00 毫秒。 */
function dayTimestamp(row: OptionIvHistoryRow): number {
  return Date.parse(row.day + 'T00:00:00Z')
}

/** 二分查找日期不晚于 limit 的最近一行回填 IV。 */
function volRowAt(
  history: readonly OptionIvHistoryRow[],
  limit: number,
): OptionIvHistoryRow | null {
  let low = 0
  let high = history.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    const sample = history[middle]
    if (sample !== undefined && dayTimestamp(sample) <= limit) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return found < 0 ? null : (history[found] ?? null)
}

/** 可画的数值；缺失与非有限值一律留空。 */
function valueOf(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null
}

defineIndicator({
  version: 2,
  name: 'OptionVolatility',
  title: '期权波动与持仓结构（副图）',
  info: '近月平值隐含波动率（ATM IV）与近月 P/C 持仓比，另叠一条 30 天常数到期的历史回填 IV 作不同期限参照。P/C 按 ×100 画在同一百分比轴上，图例已标明。数据来自宿主注入的 option 快照（BTCUSDT→BTC），没有映射或取不到数据时画空。',
  position: Position.sub,
  option: true,
  format: Format.percent,
  onBar() {
    const levels = rows()
    const barTime = time[0]
    // 采集发生在 bar 之内：按 bar 的收盘时刻比较，当前 bar 才取得到本周期内的快照。
    const barEnd = barTime + timeframe.inSeconds() * 1000
    const latest = levels.length === 0 ? null : levels[levels.length - 1]!
    const row =
      latest !== null && barEnd >= latest.capturedAt - RECENT_DAYS * DAY_MS
        ? rowAt(levels, barEnd)
        : null
    const iv = row === null ? null : valueOf(row.atmIv)
    const history = ivHistoryRows()
    const volRow = volRowAt(history, barEnd)
    const iv30d = volRow === null ? null : valueOf(volRow.atmIv)
    const ratio = row === null ? null : valueOf(row.putCallRatio)
    plot.Line(iv, 'atm-iv', { label: '近月 ATM IV', color: Color.purple })
    plot.Line(iv30d, 'atm-iv-30d', { label: '30天常数 IV', color: Color.orange })
    plot.Line(ratio === null ? null : ratio * 100, 'pcr', {
      label: 'P/C 持仓比（×100）',
      color: Color.teal,
    })
  },
})
