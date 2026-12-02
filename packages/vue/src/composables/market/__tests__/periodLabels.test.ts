/** 周期展示映射：只把标准周期换成中文文案，原值与未知值保持不动。 */
import { describe, expect, it } from 'vitest'
import { formatKLinePeriod } from '../periodLabels.js'

describe('formatKLinePeriod', () => {
  it.each([
    ['1', '1 分钟'],
    ['5', '5 分钟'],
    ['15', '15 分钟'],
    ['30', '30 分钟'],
    ['60', '1 小时'],
    ['240', '4 小时'],
    ['D', '1 日'],
    ['W', '1 周'],
    ['M', '1 月'],
    ['3M', '3 月'],
    ['12M', '12 月'],
  ])('maps %s to %s', (period, label) => {
    expect(formatKLinePeriod(period)).toBe(label)
  })

  it('keeps non-standard values untouched', () => {
    expect(formatKLinePeriod('timeshare')).toBe('timeshare')
    expect(formatKLinePeriod('5daytimeshare')).toBe('5daytimeshare')
    expect(formatKLinePeriod('unknown')).toBe('unknown')
  })
})
