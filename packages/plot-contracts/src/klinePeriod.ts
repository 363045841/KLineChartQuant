/**
 * 时间周期领域契约：规范标识、唯一解析入口、排序与展示派生。
 *
 * 周期以规范字符串表达：裸正整数为分钟，`S`/`D`/`W`/`M` 后缀为秒/日/周/月，数量 1 省略。
 * 所有周期语义只在这里解释一次，消费方不得再维护周期表或自行解析。
 */

/** 规范周期标识；合法值必须经 `parseKLinePeriod` 校验。 */
export type KLinePeriod = string

/** 标准周期常量：只作为可读别名，不是取值白名单。 */
export const KLinePeriod = {
  /** @summary 1 分钟 */
  Min1: '1',
  /** @summary 5 分钟 */
  Min5: '5',
  /** @summary 15 分钟 */
  Min15: '15',
  /** @summary 30 分钟 */
  Min30: '30',
  /** @summary 1 小时 */
  Min60: '60',
  /** @summary 4 小时 */
  Hour4: '240',
  /** @summary 日线 */
  Daily: 'D',
  /** @summary 周线 */
  Weekly: 'W',
  /** @summary 月线 */
  Monthly: 'M',
  /** @summary 季线 */
  Quarterly: '3M',
  /** @summary 年线 */
  Yearly: '12M',
} as const satisfies Record<string, string>

/** 低周期请求的虚拟调度值；不是周期，不能交给周期解析器。 */
export const AUTO_PERIOD = 'auto' as const

/** 固定时长周期的单位。 */
export type DurationPeriodUnit = 'S' | 'minute' | 'D' | 'W'

/** 解析后的固定时长周期；秒数为精确时长。 */
export interface ParsedDurationPeriod {
  readonly period: KLinePeriod
  readonly kind: 'duration'
  readonly unit: DurationPeriodUnit
  readonly count: number
  readonly seconds: number
}

/** 解析后的日历周期；排序只使用名义秒数，边界由日历规则计算。 */
export interface ParsedCalendarPeriod {
  readonly period: KLinePeriod
  readonly kind: 'calendar'
  readonly unit: 'M'
  readonly count: number
  readonly nominalSeconds: number
}

export type ParsedKLinePeriod = ParsedDurationPeriod | ParsedCalendarPeriod

const DAY_SECONDS = 86_400
const WEEK_SECONDS = 604_800
/** 排序与换算使用的月名义时长：一年 365.25 天 / 12。 */
const MONTH_NOMINAL_SECONDS = 2_629_800
const PERIOD_SHAPE = /^([1-9]\d*)?([SDWM]?)$/

/** 把周期字段归一成唯一规范写法；返回 null 表示非法输入。 */
function canonicalize(count: number, unit: 'S' | 'D' | 'W' | 'M' | 'minute'): KLinePeriod | null {
  if (!Number.isSafeInteger(count) || count < 1) return null
  if (unit === 'M') return count === 1 ? 'M' : `${count}M`
  const seconds =
    unit === 'S'
      ? count
      : unit === 'minute'
        ? count * 60
        : unit === 'D'
          ? count * DAY_SECONDS
          : count * WEEK_SECONDS
  if (seconds < 60) return count === 1 ? 'S' : `${count}S`
  if (seconds % WEEK_SECONDS === 0) {
    const weeks = seconds / WEEK_SECONDS
    return weeks === 1 ? 'W' : `${weeks}W`
  }
  if (seconds % DAY_SECONDS === 0) {
    const days = seconds / DAY_SECONDS
    return days === 1 ? 'D' : `${days}D`
  }
  if (seconds % 60 === 0) return `${seconds / 60}`
  return count === 1 ? 'S' : `${count}S`
}

/** 解析并校验规范周期；非规范写法同样拒绝，不做别名归一。 */
function parseInternal(value: string): ParsedKLinePeriod | null {
  const match = PERIOD_SHAPE.exec(value)
  if (!match) return null
  const rawCount = match[1]
  const rawUnit = match[2]
  if (rawCount === undefined && rawUnit === '') return null
  const count = rawCount === undefined ? 1 : Number(rawCount)
  const unit = rawUnit === '' ? 'minute' : rawUnit
  const canonical = canonicalize(count, unit as 'S' | 'D' | 'W' | 'M' | 'minute')
  if (canonical !== value) return null
  if (unit === 'M') {
    return {
      period: value,
      kind: 'calendar',
      unit: 'M',
      count,
      nominalSeconds: count * MONTH_NOMINAL_SECONDS,
    }
  }
  if (unit === 'S') {
    return { period: value, kind: 'duration', unit: 'S', count, seconds: count }
  }
  const seconds = unit === 'D' ? count * DAY_SECONDS : unit === 'W' ? count * WEEK_SECONDS : count * 60
  if (seconds < 60) {
    return { period: value, kind: 'duration', unit: 'S', count, seconds }
  }
  if (seconds < DAY_SECONDS) {
    return { period: value, kind: 'duration', unit: 'minute', count: seconds / 60, seconds }
  }
  if (seconds % WEEK_SECONDS === 0) {
    return {
      period: value,
      kind: 'duration',
      unit: 'W',
      count: seconds / WEEK_SECONDS,
      seconds,
    }
  }
  return {
    period: value,
    kind: 'duration',
    unit: 'D',
    count: seconds / DAY_SECONDS,
    seconds,
  }
}

/**
 * 校验并解析规范周期标识。
 *
 * @param value 待解析的周期标识
 * @returns 唯一解析结果
 * @throws TypeError 空串、非规范写法或未知单位
 */
export function parseKLinePeriod(value: string): ParsedKLinePeriod {
  const parsed = parseInternal(value)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${value}`)
  return parsed
}

/**
 * 判断字符串是否为规范 K 线周期。
 *
 * @param value 待判断的周期标识
 * @returns 是否可交给 `parseKLinePeriod`
 */
export function isKLinePeriod(value: string): value is KLinePeriod {
  return parseInternal(value) !== null
}

/** 不含解析开销的排序键；调用方必须已持有规范周期。 */
function sortKey(parsed: ParsedKLinePeriod): { readonly seconds: number; readonly kind: number } {
  return parsed.kind === 'duration'
    ? { seconds: parsed.seconds, kind: 0 }
    : { seconds: parsed.nominalSeconds, kind: 1 }
}

/**
 * 比较两个周期的粗细顺序。
 *
 * 固定时长按精确秒数比较；日历月按名义月长比较；名义值相同的固定时长按更粗处理。
 *
 * @param left 左侧周期
 * @param right 右侧周期
 * @returns 负数表示 left 更细，0 表示同一周期，正数表示 right 更细
 */
export function compareKLinePeriod(left: KLinePeriod, right: KLinePeriod): number {
  if (left === right) return 0
  const a = parseInternal(left)
  const b = parseInternal(right)
  if (a === null) throw new TypeError(`非规范 K 线周期：${left}`)
  if (b === null) throw new TypeError(`非规范 K 线周期：${right}`)
  const ka = sortKey(a)
  const kb = sortKey(b)
  if (ka.seconds !== kb.seconds) return ka.seconds - kb.seconds
  return ka.kind - kb.kind
}

/**
 * 返回周期的名义时长秒数，用于时间轴换算与排序派生。
 *
 * 日历月返回名义月长，不等于日历边界算法结果。
 *
 * @param period 规范周期
 * @returns 名义秒数
 */
export function klinePeriodSeconds(period: KLinePeriod): number {
  const parsed = parseInternal(period)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${period}`)
  return parsed.kind === 'duration' ? parsed.seconds : parsed.nominalSeconds
}

/**
 * 生成周期展示文案；只从解析结果派生，不查表。
 *
 * @param period 规范周期
 * @returns 展示标签
 */
export function formatKLinePeriod(period: KLinePeriod): string {
  const parsed = parseInternal(period)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${period}`)
  if (parsed.kind === 'calendar') return `${parsed.count} 月`
  if (parsed.unit === 'S') return `${parsed.seconds} 秒`
  if (parsed.unit === 'minute') {
    const minutes = parsed.count
    if (minutes < 60) return `${minutes} 分钟`
    if (minutes % 60 === 0) return `${minutes / 60} 小时`
    return `${minutes} 分钟`
  }
  if (parsed.unit === 'D') return `${parsed.count} 日`
  return `${parsed.count} 周`
}

/** 周期是否低于日线（固定时长且不足一天）。 */
export function isIntradayKLinePeriod(period: KLinePeriod): boolean {
  const parsed = parseInternal(period)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${period}`)
  return parsed.kind === 'duration' && parsed.seconds < DAY_SECONDS
}

/** 周期是否以分钟为规范单位。 */
export function isMinuteKLinePeriod(period: KLinePeriod): boolean {
  const parsed = parseInternal(period)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${period}`)
  return parsed.kind === 'duration' && parsed.unit === 'minute'
}

/** 周期是否正好是日线。 */
export function isDailyKLinePeriod(period: KLinePeriod): boolean {
  const parsed = parseInternal(period)
  if (parsed === null) throw new TypeError(`非规范 K 线周期：${period}`)
  return parsed.kind === 'duration' && parsed.unit === 'D' && parsed.count === 1
}
