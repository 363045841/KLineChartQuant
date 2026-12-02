/**
 * K 线周期旧值的一次性迁移。
 *
 * 旧版本用 `1min` / `daily` 这类描述性名字，新版本统一为 TV/Pine 的周期写法
 * （`1` / `D` / `240` …）。本模块是唯一允许出现旧值的地方：读取旧数据时转换，
 * 写回新值；运行时不再接受旧值。
 */
import type { SymbolSpec } from '../symbolSpec.js'
import { isKLinePeriod, type InstrumentDescriptor } from './types.js'

/** 旧周期值到新周期值的冻结映射；禁止跟随新周期清单调整。 */
const LEGACY_PERIODS: Readonly<Record<string, string>> = {
  '1min': '1',
  '5min': '5',
  '15min': '15',
  '30min': '30',
  '60min': '60',
  '4h': '240',
  daily: 'D',
  weekly: 'W',
  monthly: 'M',
  quarterly: '3M',
  yearly: '12M',
}

/**
 * 把单个周期值迁移成新写法；未知值原样返回。
 *
 * @param value 存储或协议里的周期值
 */
export function migrateLegacyPeriod(value: string): string {
  return LEGACY_PERIODS[value] ?? value
}

/**
 * 迁移品种能力里声明的周期数组。
 *
 * @param instrument 存储里的品种描述
 * @returns 没有旧值时返回入参本身
 */
export function migrateLegacyInstrument<T extends InstrumentDescriptor>(instrument: T): T {
  const bars = instrument.capabilities.bars
  if (bars === undefined) return instrument
  let changed = false
  const periods = bars.periods.map((period) => {
    const next = migrateLegacyPeriod(period)
    if (next === period) return period
    if (!isKLinePeriod(next)) return period
    changed = true
    return next
  })
  if (!changed) return instrument
  return Object.freeze({
    ...instrument,
    capabilities: { ...instrument.capabilities, bars: { ...bars, periods } },
  }) as T
}

/**
 * 迁移序列选择里的周期与品种能力。
 *
 * @param spec 存储里的品种选择
 * @returns 没有旧值时返回入参本身
 */
export function migrateLegacySymbolSpec<T extends SymbolSpec>(spec: T): T {
  const instrument = migrateLegacyInstrument(spec.instrument)
  const period = spec.period === undefined ? undefined : migrateLegacyPeriod(spec.period)
  if (instrument === spec.instrument && period === spec.period) return spec
  return (period === undefined ? { ...spec, instrument } : { ...spec, instrument, period }) as T
}
