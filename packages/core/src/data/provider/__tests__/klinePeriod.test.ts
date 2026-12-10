/**
 * 周期契约：宿主与脚本共用同一张 TV/Pine 值表，旧值不再被接受。
 */
import { Timeframe } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { isKLinePeriod, KLINE_PERIODS } from '../types.js'

describe('KLinePeriod', () => {
  it('与脚本 Timeframe 共用同一张值表，但不含 auto', () => {
    // auto 是低周期请求的虚拟档位，由宿主解析成真实周期后再取数，不是可请求的 K 线周期。
    const requested = Object.values(Timeframe).filter((value) => value !== Timeframe.auto)
    expect(KLINE_PERIODS).toEqual(requested)
  })

  it('拒绝把 auto 当成 K 线周期', () => {
    expect(isKLinePeriod(Timeframe.auto)).toBe(false)
  })

  it.each(KLINE_PERIODS)('接受 %s', (period) => {
    expect(isKLinePeriod(period)).toBe(true)
  })

  it.each(['1min', '5min', '60min', '4h', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'])(
    '拒绝旧周期值 %s',
    (period) => {
      expect(isKLinePeriod(period)).toBe(false)
    },
  )
})
