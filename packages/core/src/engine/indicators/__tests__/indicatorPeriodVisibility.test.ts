/** 指标周期可见性：解析结果与范围判定由唯一周期模块派生，测试覆盖单位映射与越界。 */
import { describe, expect, it } from 'vitest'
import { KLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
import type { IndicatorMetadata } from '../indicatorMetadata.js'
import { isIndicatorVisibleOnPeriod, parseIndicatorPeriod } from '../indicatorPeriodVisibility.js'

describe('parseIndicatorPeriod', () => {
  it.each([
    { period: KLinePeriod.Min15, unit: 'minute', value: 15 },
    { period: KLinePeriod.Min60, unit: 'hour', value: 1 },
    { period: KLinePeriod.Hour4, unit: 'hour', value: 4 },
    { period: KLinePeriod.Daily, unit: 'day', value: 1 },
    { period: KLinePeriod.Weekly, unit: 'week', value: 1 },
    { period: KLinePeriod.Monthly, unit: 'month', value: 1 },
    { period: KLinePeriod.Quarterly, unit: 'quarter', value: 1 },
    { period: KLinePeriod.Yearly, unit: 'quarter', value: 4 },
    { period: '30S', unit: 'second', value: 30 },
    { period: '6W', unit: 'week', value: 6 },
  ])('$period -> $unit $value', ({ period, unit, value }) => {
    expect(parseIndicatorPeriod(period)).toEqual({ unit, value })
  })

  it('非规范周期显式拒绝', () => {
    expect(() => parseIndicatorPeriod('bogus')).toThrow(TypeError)
  })
})

describe('isIndicatorVisibleOnPeriod', () => {
  const units = [{ unit: 'minute' }, { unit: 'hour' }] satisfies IndicatorMetadata['visiblePeriods']
  const bounded = [{ unit: 'minute', min: 5, max: 30 }] satisfies IndicatorMetadata['visiblePeriods']
  it.each([
    { scenario: '未声明范围', period: 'D', ranges: undefined, visible: true },
    { scenario: '空范围', period: 'D', ranges: [], visible: true },
    { scenario: '命中分钟单位', period: '5', ranges: units, visible: true },
    { scenario: '命中小时单位', period: '240', ranges: units, visible: true },
    { scenario: '单位不匹配', period: 'D', ranges: units, visible: false },
    { scenario: '低于下界', period: '1', ranges: bounded, visible: false },
    { scenario: '下界内', period: '5', ranges: bounded, visible: true },
    { scenario: '上界内', period: '30', ranges: bounded, visible: true },
    { scenario: '超过上界', period: '60', ranges: bounded, visible: false },
  ])('$scenario', ({ period, ranges, visible }) => {
    expect(isIndicatorVisibleOnPeriod(period, ranges)).toBe(visible)
  })

  it('时间可见性与指标范围同时约束', () => {
    expect(
      isIndicatorVisibleOnPeriod(KLinePeriod.Daily, undefined, {
        mode: 'above',
        period: KLinePeriod.Daily,
      }),
    ).toBe(true)
    expect(
      isIndicatorVisibleOnPeriod(KLinePeriod.Min60, undefined, {
        mode: 'above',
        period: KLinePeriod.Daily,
      }),
    ).toBe(false)
  })
})
