/** 两种执行后端共用时间语义；Intl只在宿主执行，VM不自行猜测时区或交易日。 */
import { parseKLinePeriod } from './klinePeriod.js'
import {
  DAY_MS,
  dayBoundaryMinutes,
  resolveSessionZone,
  tradingDayIndex,
  wallClockParts,
  wallClockToUtc,
} from './sessionTime.js'
import type { ScriptMarketSession, ScriptSessionRange, ScriptTimeContext } from './time.js'

/**
 * 周期的名义秒数；只由唯一周期解析器派生，月按名义月长返回。
 *
 * @param value 规范周期标识
 * @returns 名义秒数
 */
export function timeframeSeconds(value: string): number {
  const parsed = parseKLinePeriod(value)
  return parsed.kind === 'duration' ? parsed.seconds : parsed.nominalSeconds
}

const SESSION_VARIANT_LIMIT = 16
const SESSION_DAY_LIMIT = 128
const CUSTOM_CACHE_LIMIT = 64

const SESSION_KINDS = ['regular', 'premarket', 'postmarket', 'overnight'] as const
type SessionKind = (typeof SESSION_KINDS)[number]
type PeriodKind = SessionKind | 'custom'

interface ResolvedSessionRange {
  readonly start: number
  readonly end: number
  readonly tradingDay: number
}

interface TradingDayEnvelope {
  readonly start: number
  readonly end: number
}

const EMPTY_RANGES: readonly ScriptSessionRange[] = Object.freeze([])
const EMPTY_ACTIVE_RANGES: readonly ResolvedSessionRange[] = Object.freeze([])

const sessionRanges = new WeakMap<
  ScriptMarketSession,
  Map<string, Map<number, readonly ResolvedSessionRange[]>>
>()
const sessionEnvelopes = new WeakMap<
  ScriptMarketSession,
  Map<string, Map<number, TradingDayEnvelope>>
>()
const customSpecifications = new Map<
  string,
  { days: string; ranges: readonly ScriptSessionRange[] }
>()

/** FIFO 淘汰单项，不在高频命中路径创建闭包或维护访问顺序。 */
function remember<K, V>(cache: Map<K, V>, key: K, value: V, limit: number): V {
  if (cache.size >= limit && !cache.has(key)) cache.delete(cache.keys().next().value!)
  cache.set(key, value)
  return value
}

/** 交易日索引对应的 UTC 日历字段；索引本身是“交易日日期”的日序号。 */
function tradingDateInfo(tradingDay: number) {
  const date = new Date(tradingDay * DAY_MS)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  return {
    year,
    weekday: date.getUTCDay(),
    isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

/** 自定义Pine时段字符串支持多段、星期过滤与跨午夜。 */
function customRanges(value: string): { days: string; ranges: readonly ScriptSessionRange[] } {
  const cached = customSpecifications.get(value)
  if (cached) return cached
  const [hours, days = '1234567'] = value.split(':')
  if (hours === '24x7')
    return remember(
      customSpecifications,
      value,
      { days, ranges: [{ open: 0, close: 1440 }] },
      CUSTOM_CACHE_LIMIT,
    )
  const list = hours!.split(',').map((item) => {
    const match = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(item)
    if (!match) throw new TypeError('session应为HHmm-HHmm，可附加:1234567')
    const open = Number(match[1]) * 60 + Number(match[2])
    let close = Number(match[3]) * 60 + Number(match[4])
    if (open >= 1440 || close > 1440 || Number(match[2]) > 59 || Number(match[4]) > 59)
      throw new TypeError('无效的session时间')
    if (close <= open) close += 1440
    return { open, close }
  })
  return remember(customSpecifications, value, { days, ranges: list }, CUSTOM_CACHE_LIMIT)
}

/** 某一类交易时段的基础模板。 */
function templateForKind(
  session: ScriptMarketSession,
  kind: SessionKind,
): readonly ScriptSessionRange[] {
  switch (kind) {
    case 'regular':
      return session.sessions
    case 'premarket':
      return session.premarket ?? EMPTY_RANGES
    case 'postmarket':
      return session.postmarket ?? EMPTY_RANGES
    case 'overnight':
      return session.overnight ?? EMPTY_RANGES
  }
}

/**
 * 取某交易日的时段模板。
 *
 * 休市日与 `tradingDays` 对所有时段生效；常规早收 `specialSessions` 只覆盖 regular。
 */
function templatesForTradingDay(
  tradingDay: number,
  session: ScriptMarketSession,
  kind: PeriodKind,
  custom: string | undefined,
): readonly ScriptSessionRange[] {
  const { year, weekday, isoDate } = tradingDateInfo(tradingDay)
  if (kind === 'custom') {
    if (custom === undefined) throw new TypeError('自定义时段缺少 session 字符串')
    const specification = customRanges(custom)
    return specification.days.includes(String(weekday + 1)) ? specification.ranges : EMPTY_RANGES
  }
  const calendar = session.calendars?.find((item) => item.year === year)
  if (calendar?.closedDates.includes(isoDate)) return EMPTY_RANGES
  if (kind === 'regular') {
    const special = calendar?.specialSessions.find((item) => item.date === isoDate)
    if (special) return special.sessions
  }
  if (session.tradingDays && !session.tradingDays.includes(weekday)) return EMPTY_RANGES
  return templateForKind(session, kind)
}

/**
 * 把日内模板挂到指定交易日上。
 *
 * 交易日起点为 B>0 时，交易日 T 覆盖 [T-1 的 B, T 的 B)；开时刻不早于 B 的时段
 * 属于前一自然日，否则属于交易日当日。省略 dayBoundary 时全部属于当日。
 */
function anchorRanges(
  tradingDay: number,
  templates: readonly ScriptSessionRange[],
  boundaryMinutes: number,
  zone: string,
): readonly ResolvedSessionRange[] {
  if (templates.length === 0) return EMPTY_ACTIVE_RANGES
  const resolved: ResolvedSessionRange[] = []
  for (const range of templates) {
    const anchorDay =
      boundaryMinutes > 0 && range.open >= boundaryMinutes ? tradingDay - 1 : tradingDay
    resolved.push({
      start: wallClockToUtc(anchorDay, range.open, zone),
      end: wallClockToUtc(anchorDay, range.close, zone),
      tradingDay,
    })
  }
  return resolved.sort((left, right) => left.start - right.start)
}

/** 某交易日的实际时段片段；缓存键包含时区、时段类型与自定义规则。 */
function rangesForTradingDay(
  tradingDay: number,
  session: ScriptMarketSession,
  kind: PeriodKind,
  custom: string | undefined,
  zone: string,
): readonly ResolvedSessionRange[] {
  let variants = sessionRanges.get(session)
  if (!variants) {
    variants = new Map()
    sessionRanges.set(session, variants)
  }
  const key = `${zone}\0${kind}\0${custom === undefined ? '' : custom}`
  let days = variants.get(key)
  if (!days) days = remember(variants, key, new Map(), SESSION_VARIANT_LIMIT)
  const cached = days.get(tradingDay)
  if (cached) return cached
  return remember(
    days,
    tradingDay,
    anchorRanges(
      tradingDay,
      templatesForTradingDay(tradingDay, session, kind, custom),
      dayBoundaryMinutes(session),
      zone,
    ),
    SESSION_DAY_LIMIT,
  )
}

/** 指定交易日外的 dayBoundary 区间；作为无交易时段时的稳定周期包络。 */
function tradingDayBounds(
  tradingDay: number,
  boundaryMinutes: number,
  zone: string,
): TradingDayEnvelope {
  const startDay = boundaryMinutes > 0 ? tradingDay - 1 : tradingDay
  return {
    start: wallClockToUtc(startDay, boundaryMinutes, zone),
    end: wallClockToUtc(startDay + 1, boundaryMinutes, zone),
  }
}

/** 当前时间所属的指定类型时段片段；跨日界时段回看前一个交易日。 */
function activeSessionRange(
  timestamp: number,
  session: ScriptMarketSession,
  kind: PeriodKind,
  custom: string | undefined,
  zone: string,
): ResolvedSessionRange | undefined {
  const tradingDay = tradingDayIndex(timestamp, session, zone)
  for (const day of [tradingDay, tradingDay - 1]) {
    const active = rangesForTradingDay(day, session, kind, custom, zone).find(
      (range) => timestamp >= range.start && timestamp < range.end,
    )
    if (active) return active
  }
  return undefined
}

/** 当前时间属于哪一日内交易时段；常规盘优先，用于盘中周期分桶。 */
function activeTradingRange(
  timestamp: number,
  session: ScriptMarketSession,
  zone: string,
): ResolvedSessionRange | undefined {
  const tradingDay = tradingDayIndex(timestamp, session, zone)
  for (const day of [tradingDay, tradingDay - 1]) {
    for (const kind of SESSION_KINDS) {
      const active = rangesForTradingDay(day, session, kind, undefined, zone).find(
        (range) => timestamp >= range.start && timestamp < range.end,
      )
      if (active) return active
    }
  }
  return undefined
}

/** D 周期包络：该交易日全部交易时段（或自定义时段）的首尾；无时段时退到日界区间。 */
function tradingDayEnvelope(
  tradingDay: number,
  session: ScriptMarketSession,
  custom: string | undefined,
  zone: string,
): TradingDayEnvelope {
  let variants = sessionEnvelopes.get(session)
  if (!variants) {
    variants = new Map()
    sessionEnvelopes.set(session, variants)
  }
  const key = `${zone}\0${custom === undefined ? '' : custom}`
  let days = variants.get(key)
  if (!days) days = remember(variants, key, new Map(), SESSION_VARIANT_LIMIT)
  const cached = days.get(tradingDay)
  if (cached) return cached
  let envelope: TradingDayEnvelope
  if (custom !== undefined) {
    const ranges = rangesForTradingDay(tradingDay, session, 'custom', custom, zone)
    const first = ranges[0]
    const last = ranges[ranges.length - 1]
    if (first === undefined || last === undefined) {
      throw new TypeError('自定义时段缺少可用的交易日范围')
    }
    envelope = { start: first.start, end: last.end }
  } else {
    const ranges = SESSION_KINDS.flatMap((kind) =>
      rangesForTradingDay(tradingDay, session, kind, undefined, zone),
    ).sort((left, right) => left.start - right.start)
    if (ranges.length === 0) {
      envelope = tradingDayBounds(tradingDay, dayBoundaryMinutes(session), zone)
    } else {
      let start = ranges[0]!.start
      let end = ranges[0]!.end
      for (const range of ranges) {
        if (range.start < start) start = range.start
        if (range.end > end) end = range.end
      }
      envelope = { start, end }
    }
  }
  return remember(days, tradingDay, envelope, SESSION_DAY_LIMIT)
}

/** 月序号的月初 UTC 日索引；用于月/季/年周期的日界边界。 */
function monthStartDayIndex(ordinal: number): number {
  const year = Math.floor(ordinal / 12)
  const month = ordinal - year * 12
  return Math.floor(Date.UTC(year, month, 1) / DAY_MS)
}

/** 宿主时间入口：open/close返回周期边界，tradingday用于跨午夜分组，market等返回0/1。 */
export function timeValue(
  context: ScriptTimeContext | undefined,
  mode: string,
  period: string,
  timestamp: number,
  custom?: string,
  timezone?: string,
): number {
  if (!context) throw new Error('脚本时间API需要宿主提供图表周期和市场交易时段')
  if (!Number.isFinite(timestamp)) return Number.NaN
  const { session } = context
  const zone = resolveSessionZone(session, timezone)

  if (mode === 'market') {
    const active =
      custom === undefined
        ? activeSessionRange(timestamp, session, 'regular', undefined, zone)
        : activeSessionRange(timestamp, session, 'custom', custom, zone)
    return active ? 1 : 0
  }
  if (mode === 'premarket' || mode === 'postmarket' || mode === 'overnight') {
    return activeSessionRange(timestamp, session, mode, undefined, zone) ? 1 : 0
  }

  const customActive =
    custom === undefined
      ? undefined
      : activeSessionRange(timestamp, session, 'custom', custom, zone)
  if (custom !== undefined && customActive === undefined) return Number.NaN
  const tradingDay = tradingDayIndex(timestamp, session, zone)
  if (mode === 'tradingday') return tradingDay * DAY_MS

  const active =
    custom === undefined ? activeTradingRange(timestamp, session, zone) : customActive
  const normalized = period || context.period
  const parsed = parseKLinePeriod(normalized)
  let start: number
  let end: number
  if (parsed.kind === 'duration' && (parsed.unit === 'minute' || parsed.unit === 'S')) {
    const duration = parsed.seconds * 1000
    const origin =
      active === undefined
        ? wallClockToUtc(wallClockParts(timestamp, zone).localDayIndex, 0, zone)
        : active.start
    start = origin + Math.floor((timestamp - origin) / duration) * duration
    end = start + duration
    if (active !== undefined) end = Math.min(end, active.end)
  } else if (parsed.kind === 'calendar') {
    const tradingDate = new Date(tradingDay * DAY_MS)
    const ordinal = tradingDate.getUTCFullYear() * 12 + tradingDate.getUTCMonth()
    const from = Math.floor(ordinal / parsed.count) * parsed.count
    const boundaryMinutes = dayBoundaryMinutes(session)
    start = tradingDayBounds(monthStartDayIndex(from), boundaryMinutes, zone).start
    end = tradingDayBounds(
      monthStartDayIndex(from + parsed.count),
      boundaryMinutes,
      zone,
    ).start
  } else {
    const isWeek = parsed.kind === 'duration' && parsed.unit === 'W'
    const span = isWeek ? parsed.count * 7 : parsed.count
    const from = isWeek
      ? Math.floor((tradingDay + 3) / span) * span - 3
      : Math.floor(tradingDay / span) * span
    if (!isWeek && parsed.count === 1) {
      const envelopeDay = active === undefined ? tradingDay : active.tradingDay
      const envelope = tradingDayEnvelope(envelopeDay, session, custom, zone)
      start = envelope.start
      end = envelope.end
    } else {
      const boundaryMinutes = dayBoundaryMinutes(session)
      start = tradingDayBounds(from, boundaryMinutes, zone).start
      end = tradingDayBounds(from + span, boundaryMinutes, zone).start
    }
  }
  return mode === 'close' ? end : start
}
