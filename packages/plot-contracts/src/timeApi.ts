/** 两种执行后端共用时间语义；Intl只在宿主执行，VM不自行猜测时区或交易日。 */
import { parseKLinePeriod } from './klinePeriod.js'
import type { ScriptMarketSession, ScriptSessionRange, ScriptTimeContext } from './time.js'

const DAY = 86_400_000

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

// 各级缓存都有容量上限；会话缓存以只读配置对象为弱键，配置替换后自然失效。
const ZONE_CACHE_LIMIT = 8
const DATE_PARTS_CACHE_LIMIT = 8192
const WALL_CACHE_LIMIT = 512
const SESSION_VARIANT_LIMIT = 16
const SESSION_DAY_LIMIT = 128
const CUSTOM_CACHE_LIMIT = 64

interface DateParts {
  readonly year: number
  readonly month: number
  readonly day: number
  readonly minute: number
  readonly dayIndex: number
  readonly date: string
}
interface ZoneClock {
  readonly formatter: Intl.DateTimeFormat
  readonly dates: Map<number, DateParts>
  readonly walls: Map<number, number>
}
interface ActiveSessionRange {
  readonly start: number
  readonly end: number
  readonly day: number
  readonly range: ScriptSessionRange
}
const zoneClocks = new Map<string, ZoneClock>()
const sessionDays = new WeakMap<
  ScriptMarketSession,
  Map<string, Map<number, readonly ActiveSessionRange[]>>
>()
const extendedClocks = new WeakMap<
  ScriptMarketSession,
  {
    premarket: ScriptMarketSession
    postmarket: ScriptMarketSession
    overnight: ScriptMarketSession
  }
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

/** 按时区复用 formatter、日期字段与墙钟换算，最多保留固定数量的时区。 */
function zoneClock(zone: string): ZoneClock {
  const cached = zoneClocks.get(zone)
  if (cached) return cached
  return remember(
    zoneClocks,
    zone,
    {
      formatter: new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
      dates: new Map(),
      walls: new Map(),
    },
    ZONE_CACHE_LIMIT,
  )
}

/** 同一时间戳复用日期字段；保留完整时间戳键以兼容历史时区的秒级偏移。 */
function parts(timestamp: number, zone: string): DateParts {
  const clock = zoneClock(zone)
  const cached = clock.dates.get(timestamp)
  if (cached) return cached
  let year = 0
  let month = 0
  let day = 0
  let hour = 0
  let minute = 0
  for (const part of clock.formatter.formatToParts(timestamp)) {
    if (part.type === 'year') year = Number(part.value)
    else if (part.type === 'month') month = Number(part.value)
    else if (part.type === 'day') day = Number(part.value)
    else if (part.type === 'hour') hour = Number(part.value)
    else if (part.type === 'minute') minute = Number(part.value)
  }
  return remember(
    clock.dates,
    timestamp,
    {
      year,
      month,
      day,
      minute: hour * 60 + minute,
      dayIndex: Math.floor(Date.UTC(year, month - 1, day) / DAY),
      date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    },
    DATE_PARTS_CACHE_LIMIT,
  )
}

/** 交易所当地墙钟转为UTC；迭代修正同时覆盖夏令时与跨午夜。 */
function wall(dayIndex: number, minute: number, zone: string): number {
  const desired = dayIndex * DAY + minute * 60_000
  const clock = zoneClock(zone)
  const cached = clock.walls.get(desired)
  if (cached !== undefined) return cached
  let value = desired
  for (let pass = 0; pass < 4; pass++) {
    const actual = parts(value, zone)
    const delta = desired - (actual.dayIndex * DAY + actual.minute * 60_000)
    if (delta === 0) break
    value += delta
  }
  return remember(clock.walls, desired, value, WALL_CACHE_LIMIT)
}

/** 由时间戳解析所属交易日索引；有 dayBoundary 时按边界墙钟时刻归属下一交易日。 */
function tradingDayIndex(timestamp: number, session: ScriptMarketSession): number {
  const boundary = session.dayBoundary
  if (boundary) {
    const offset = dayBoundaryMinutes(boundary.time)
    const wallParts = parts(timestamp, boundary.zone)
    return wallParts.dayIndex + (offset > 0 && wallParts.minute >= offset ? 1 : 0)
  }
  return parts(timestamp, session.timeZone).dayIndex
}

/** 官方年度例外优先于星期模板；按交易日日期而非时间戳当地日期匹配日历。 */
function ranges(timestamp: number, session: ScriptMarketSession): readonly ScriptSessionRange[] {
  const tradingDay = tradingDayIndex(timestamp, session)
  const date = new Date(tradingDay * DAY)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const dayOfMonth = date.getUTCDate()
  const tradingDate = `${year}-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`
  const calendar = session.calendars?.find((item) => item.year === year)
  if (calendar?.closedDates.includes(tradingDate)) return []
  const special = calendar?.specialSessions.find((item) => item.date === tradingDate)
  if (special) return special.sessions
  if (session.tradingDays && !session.tradingDays.includes(date.getUTCDay())) return []
  return session.sessions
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

/** 一天的实际时段只构建一次，保留既有星期、例外日历、自定义时区与 DST 换算语义。 */
function dayRanges(
  day: number,
  session: ScriptMarketSession,
  custom: string | undefined,
  zone: string,
): readonly ActiveSessionRange[] {
  let variants = sessionDays.get(session)
  if (!variants) {
    variants = new Map()
    sessionDays.set(session, variants)
  }
  const key = `${zone}\0${custom || ''}`
  let days = variants.get(key)
  if (!days) days = remember(variants, key, new Map(), SESSION_VARIANT_LIMIT)
  const cached = days.get(day)
  if (cached) return cached
  const specification = custom ? customRanges(custom) : undefined
  const active: ActiveSessionRange[] = []
  if (!specification || specification.days.includes(String(new Date(day * DAY).getUTCDay() + 1))) {
    // 以模板首段起点解析交易日：夜盘段起点可能已越过 dayBoundary，应归下一交易日。
    const probeMinute = session.sessions[0]?.open ?? 720
    const sessionRanges = specification?.ranges ?? ranges(wall(day, probeMinute, zone), session)
    for (const range of sessionRanges) {
      active.push({
        start: wall(day, range.open, zone),
        end: wall(day, range.close, zone),
        day,
        range,
      })
    }
  }
  return remember(days, day, active, SESSION_DAY_LIMIT)
}

/** 返回当前时间所属的实际session片段；午休不计入常规盘，隔夜片段保留所属起始日。 */
function activeRange(
  timestamp: number,
  session: ScriptMarketSession,
  custom?: string,
  zone = session.timeZone,
) {
  const local = parts(timestamp, zone)
  for (const shift of [0, -1]) {
    const day = local.dayIndex + shift
    for (const active of dayRanges(day, session, custom, zone))
      if (timestamp >= active.start && timestamp < active.end) return active
  }
  return undefined
}

/** 扩展时段只继承休市日；常规盘的早收/特殊时段不覆盖盘前、盘后与夜盘。 */
function withoutSpecialSessions(session: ScriptMarketSession): ScriptMarketSession {
  if (session.calendars === undefined) return session
  return {
    ...session,
    calendars: session.calendars.map((calendar) =>
      calendar.specialSessions.length === 0 ? calendar : { ...calendar, specialSessions: [] },
    ),
  }
}

/** 盘前盘后与夜盘会话按原配置身份复用，避免每次查询复制整个市场配置。 */
function extendedSession(
  session: ScriptMarketSession,
  mode: 'premarket' | 'postmarket' | 'overnight',
): ScriptMarketSession {
  let cached = extendedClocks.get(session)
  if (!cached) {
    const cleared = withoutSpecialSessions(session)
    cached = {
      premarket: { ...cleared, sessions: session.premarket ?? [] },
      postmarket: { ...cleared, sessions: session.postmarket ?? [] },
      overnight: { ...cleared, sessions: session.overnight ?? [] },
    }
    extendedClocks.set(session, cached)
  }
  return cached[mode]
}

/** 把 `HH:mm` 解析成当日分钟数；配置写错时直接报错。 */
function dayBoundaryMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) throw new TypeError(`dayBoundary.time 必须是 HH:mm：${value}`)
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) throw new TypeError(`dayBoundary.time 超出范围：${value}`)
  return hour * 60 + minute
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
  const zone = timezone || context.session.timeZone
  const active = activeRange(timestamp, context.session, custom, zone)
  if (mode === 'market') return active ? 1 : 0
  if (mode === 'premarket' || mode === 'postmarket' || mode === 'overnight') {
    return activeRange(timestamp, extendedSession(context.session, mode), undefined, zone) ? 1 : 0
  }
  if (custom && !active) return Number.NaN
  const local = parts(timestamp, zone)
  const dayIndex = active?.day ?? local.dayIndex
  const tradingDay = dayIndex + (active && active.range.close > 1440 ? 1 : 0)
  if (mode === 'tradingday') {
    if (context.session.dayBoundary) return tradingDayIndex(timestamp, context.session) * DAY
    return tradingDay * DAY
  }
  const normalized = period || context.period
  const parsed = parseKLinePeriod(normalized)
  let start: number
  let end: number
  if (parsed.kind === 'duration' && (parsed.unit === 'minute' || parsed.unit === 'S')) {
    const duration = parsed.seconds * 1000
    const origin = active?.start ?? wall(dayIndex, 0, zone)
    start = origin + Math.floor((timestamp - origin) / duration) * duration
    end = start + duration
    if (active) end = Math.min(end, active.end)
  } else if (parsed.kind === 'calendar') {
    const tradingDate = new Date(tradingDay * DAY)
    const ordinal = tradingDate.getUTCFullYear() * 12 + tradingDate.getUTCMonth()
    const from = Math.floor(ordinal / parsed.count) * parsed.count
    start = wall(Math.floor(Date.UTC(Math.floor(from / 12), from % 12, 1) / DAY), 0, zone)
    end = wall(
      Math.floor(
        Date.UTC(Math.floor((from + parsed.count) / 12), (from + parsed.count) % 12, 1) / DAY,
      ),
      0,
      zone,
    )
  } else {
    const isWeek = parsed.kind === 'duration' && parsed.unit === 'W'
    const span = isWeek ? parsed.count * 7 : parsed.count
    const from = isWeek
      ? Math.floor((tradingDay + 3) / span) * span - 3
      : Math.floor(tradingDay / span) * span
    if (!isWeek && parsed.count === 1 && active) {
      const dailyRanges = dayRanges(dayIndex, context.session, custom, zone)
      start = dailyRanges[0]!.start
      end = dailyRanges[dailyRanges.length - 1]!.end
    } else {
      start = wall(from, 0, zone)
      end = wall(from + span, 0, zone)
    }
  }
  return mode === 'close' ? end : start
}
