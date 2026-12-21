/**
 * 会话时间基础：墙钟换算、dayBoundary 解析与交易日归属的唯一实现。
 *
 * 交易日身份只由 `dayBoundary` 决定；时间 API 与 Core 渲染层共用这一份规则，
 * 不允许再从当前活动时段或自然日反推交易日。
 */
import type { ScriptMarketSession } from './time.js'

/** 一天的毫秒数；市场墙钟与 UTC 日期索引都用这个常量换算。 */
export const DAY_MS = 86_400_000

const ZONE_CACHE_LIMIT = 8
const DATE_PARTS_CACHE_LIMIT = 8192
const WALL_CACHE_LIMIT = 512

/** 某时区下同一时间戳的墙钟字段；`localDayIndex` 是当地自然日的 UTC 日序号。 */
export interface WallClockParts {
  readonly minuteOfDay: number
  readonly localDayIndex: number
}

interface ZoneClock {
  readonly formatter: Intl.DateTimeFormat
  readonly dates: Map<number, WallClockParts>
  readonly walls: Map<number, number>
}

const zoneClocks = new Map<string, ZoneClock>()

/** FIFO 淘汰单项，不在高频命中路径创建闭包或维护访问顺序。 */
function remember<K, V>(cache: Map<K, V>, key: K, value: V, limit: number): V {
  if (cache.size >= limit && !cache.has(key)) cache.delete(cache.keys().next().value!)
  cache.set(key, value)
  return value
}

/** 按时区复用 formatter、日期字段与墙钟换算。 */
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

/**
 * 解析时间戳在指定时区的墙钟字段。
 *
 * @param timestamp UTC 毫秒时间戳
 * @param zone IANA 时区
 * @returns 当地年月日、分钟与自然日索引
 */
export function wallClockParts(timestamp: number, zone: string): WallClockParts {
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
      minuteOfDay: hour * 60 + minute,
      localDayIndex: Math.floor(Date.UTC(year, month - 1, day) / DAY_MS),
    },
    DATE_PARTS_CACHE_LIMIT,
  )
}

/**
 * 把指定自然日与墙钟分钟换算为 UTC 时间戳。
 *
 * @param localDayIndex 当地自然日索引
 * @param minuteOfDay 当日墙钟分钟；可超过 1440 表示跨午夜
 * @param zone IANA 时区
 * @returns UTC 毫秒时间戳
 */
export function wallClockToUtc(localDayIndex: number, minuteOfDay: number, zone: string): number {
  const desired = localDayIndex * DAY_MS + minuteOfDay * 60_000
  const clock = zoneClock(zone)
  const cached = clock.walls.get(desired)
  if (cached !== undefined) return cached
  let value = desired
  for (let pass = 0; pass < 4; pass++) {
    const actual = wallClockParts(value, zone)
    const delta = desired - (actual.localDayIndex * DAY_MS + actual.minuteOfDay * 60_000)
    if (delta === 0) break
    value += delta
  }
  return remember(clock.walls, desired, value, WALL_CACHE_LIMIT)
}

/** 解析 `HH:mm` 为当日分钟数；配置写错时直接失败。 */
function parseDayBoundaryMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) throw new TypeError(`dayBoundary.time 必须是 HH:mm：${value}`)
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) throw new TypeError(`dayBoundary.time 超出范围：${value}`)
  return hour * 60 + minute
}

/**
 * 会话计算使用的有效时区。
 *
 * 显式 timezone 优先；否则采用 dayBoundary 声明的时区；未声明日界时使用市场时区。
 */
export function resolveSessionZone(
  session: Pick<ScriptMarketSession, 'timeZone' | 'dayBoundary'>,
  timezone?: string,
): string {
  return timezone ?? session.dayBoundary?.zone ?? session.timeZone
}

/** 交易日换日分钟；省略 dayBoundary 表示自然日 00:00。 */
export function dayBoundaryMinutes(
  session: Pick<ScriptMarketSession, 'dayBoundary'>,
): number {
  return session.dayBoundary === undefined
    ? 0
    : parseDayBoundaryMinutes(session.dayBoundary.time)
}

/**
 * 时间戳所属交易日的索引。
 *
 * @param timestamp UTC 毫秒时间戳
 * @param session 市场会话配置
 * @param timezone 可选的时区覆盖；省略时按 dayBoundary 时区解析
 * @returns 交易日索引（UTC 日序号）；无效时间戳返回 NaN
 */
export function tradingDayIndex(
  timestamp: number,
  session: Pick<ScriptMarketSession, 'timeZone' | 'dayBoundary'>,
  timezone?: string,
): number {
  if (!Number.isFinite(timestamp)) return Number.NaN
  const boundaryMinutes = dayBoundaryMinutes(session)
  const local = wallClockParts(timestamp, resolveSessionZone(session, timezone))
  return local.localDayIndex + (boundaryMinutes > 0 && local.minuteOfDay >= boundaryMinutes ? 1 : 0)
}
