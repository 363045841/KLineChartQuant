/** 周期契约表驱动测试：规范解析、非规范拒绝、比较、分类与展示全部只验证唯一实现。 */
import { describe, expect, it } from 'vitest'
import {
  compareKLinePeriod,
  formatKLinePeriod,
  isDailyKLinePeriod,
  isIntradayKLinePeriod,
  isKLinePeriod,
  isMinuteKLinePeriod,
  klinePeriodSeconds,
  parseKLinePeriod,
} from '../klinePeriod.js'

describe('parseKLinePeriod', () => {
  it.each([
    { value: '1', kind: 'duration', unit: 'minute', count: 1, seconds: 60 },
    { value: '15', kind: 'duration', unit: 'minute', count: 15, seconds: 900 },
    { value: '60', kind: 'duration', unit: 'minute', count: 60, seconds: 3600 },
    { value: '240', kind: 'duration', unit: 'minute', count: 240, seconds: 14400 },
    { value: 'D', kind: 'duration', unit: 'D', count: 1, seconds: 86400 },
    { value: '2D', kind: 'duration', unit: 'D', count: 2, seconds: 172800 },
    { value: 'W', kind: 'duration', unit: 'W', count: 1, seconds: 604800 },
    { value: '6W', kind: 'duration', unit: 'W', count: 6, seconds: 3628800 },
    { value: '30S', kind: 'duration', unit: 'S', count: 30, seconds: 30 },
    { value: '90S', kind: 'duration', unit: 'S', count: 90, seconds: 90 },
  ])('固定时长 $value 解析为 $kind/$unit/$count', ({ value, kind, unit, count, seconds }) => {
    expect(parseKLinePeriod(value)).toEqual({ period: value, kind, unit, count, seconds })
    expect(klinePeriodSeconds(value)).toBe(seconds)
  })

  it.each([
    { value: 'M', count: 1, nominalSeconds: 2_629_800 },
    { value: '3M', count: 3, nominalSeconds: 7_889_400 },
    { value: '12M', count: 12, nominalSeconds: 31_557_600 },
  ])('日历周期 $value 解析为 $count 个月', ({ value, count, nominalSeconds }) => {
    expect(parseKLinePeriod(value)).toEqual({
      period: value,
      kind: 'calendar',
      unit: 'M',
      count,
      nominalSeconds,
    })
    expect(klinePeriodSeconds(value)).toBe(nominalSeconds)
  })

  it.each([
    'auto',
    '',
    '0',
    '01',
    '00',
    '1440',
    '2880',
    '7D',
    '1D',
    '1W',
    '1M',
    '1S',
    '4h',
    '1min',
    '60min',
    'daily',
    ' weekly',
    '1.5',
  ])('拒绝非规范写法 "%s"', (value) => {
    expect(isKLinePeriod(value)).toBe(false)
    expect(() => parseKLinePeriod(value)).toThrow(TypeError)
  })
})

describe('compareKLinePeriod', () => {
  it.each([
    ['60', '240'],
    ['240', 'D'],
    ['D', 'W'],
    ['W', 'M'],
    ['M', '3M'],
    ['3M', '12M'],
    ['30S', '1'],
    ['1', '60'],
  ])('%s 细于 %s', (finer, coarser) => {
    expect(compareKLinePeriod(finer, coarser)).toBeLessThan(0)
    expect(compareKLinePeriod(coarser, finer)).toBeGreaterThan(0)
  })

  it('同一规范周期比较为 0', () => {
    expect(compareKLinePeriod('240', '240')).toBe(0)
  })

  it('名义时长相同的固定时长排在日历周期之前', () => {
    expect(compareKLinePeriod('43830', 'M')).toBeLessThan(0)
  })

  it('非法周期显式拒绝，不在比较中当作未知值', () => {
    expect(() => compareKLinePeriod('4h', 'D')).toThrow(TypeError)
  })
})

describe('周期分类与展示派生', () => {
  it.each([
    { period: '30S', minute: false, intraday: true, daily: false, label: '30秒' },
    { period: '1', minute: true, intraday: true, daily: false, label: '1分' },
    { period: '60', minute: true, intraday: true, daily: false, label: '1小时' },
    { period: '240', minute: true, intraday: true, daily: false, label: '4小时' },
    { period: 'D', minute: false, intraday: false, daily: true, label: '1日' },
    { period: 'W', minute: false, intraday: false, daily: false, label: '1周' },
    { period: '3M', minute: false, intraday: false, daily: false, label: '3月' },
    { period: '12M', minute: false, intraday: false, daily: false, label: '12月' },
  ])('$period 的分类与标签由解析结果派生', ({ period, minute, intraday, daily, label }) => {
    expect(isMinuteKLinePeriod(period)).toBe(minute)
    expect(isIntradayKLinePeriod(period)).toBe(intraday)
    expect(isDailyKLinePeriod(period)).toBe(daily)
    expect(formatKLinePeriod(period)).toBe(label)
  })

  it('非法周期在分类和展示入口拒绝', () => {
    expect(() => formatKLinePeriod('4h')).toThrow(TypeError)
    expect(() => isIntradayKLinePeriod('bogus')).toThrow(TypeError)
  })
})
