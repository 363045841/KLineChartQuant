/** 自动明细选档：候选周期必须来自调用方注入的能力集合，排序与预算规则表驱动。 */
import { describe, expect, it } from 'vitest'
import { KLinePeriod, type KLinePeriod as Period } from '@363045841yyt/klinechart-plot-contracts'
import { resolveAutoDetail } from '../impl/autoDetail.js'

const STANDARD: readonly Period[] = [
  KLinePeriod.Min1,
  KLinePeriod.Min5,
  KLinePeriod.Min15,
  KLinePeriod.Min30,
  KLinePeriod.Min60,
  KLinePeriod.Hour4,
  KLinePeriod.Daily,
  KLinePeriod.Weekly,
  KLinePeriod.Monthly,
  KLinePeriod.Quarterly,
  KLinePeriod.Yearly,
]

describe('resolveAutoDetail', () => {
  it.each([
    {
      name: '5 分钟主图预算够用时选 1 分钟',
      main: KLinePeriod.Min5,
      available: STANDARD,
      window: 8 * 1440,
      budget: 20000,
      period: KLinePeriod.Min1,
      bars: 11520,
    },
    {
      name: '5 分钟主图预算不足时加粗到 5 分钟',
      main: KLinePeriod.Min5,
      available: STANDARD,
      window: 8 * 1440,
      budget: 6000,
      period: KLinePeriod.Min5,
      bars: 2304,
    },
    {
      name: '1 小时主图预算充足时选 5 分钟',
      main: KLinePeriod.Min60,
      available: STANDARD,
      window: 8 * 1440,
      budget: 6000,
      period: KLinePeriod.Min5,
      bars: 2304,
    },
    {
      name: '日线主图按预算加粗到 4 小时',
      main: KLinePeriod.Daily,
      available: STANDARD,
      window: 400 * 1440,
      budget: 6000,
      period: KLinePeriod.Hour4,
      bars: 2400,
    },
    {
      name: '周线主图取 4 小时',
      main: KLinePeriod.Weekly,
      available: STANDARD,
      window: 90 * 1440,
      budget: 6000,
      period: KLinePeriod.Hour4,
      bars: 540,
    },
    {
      name: '月线主图取日线',
      main: KLinePeriod.Monthly,
      available: STANDARD,
      window: 365 * 1440,
      budget: 6000,
      period: KLinePeriod.Daily,
      bars: 365,
    },
    {
      name: '年线主图取日线',
      main: KLinePeriod.Yearly,
      available: STANDARD,
      window: 365 * 1440,
      budget: 6000,
      period: KLinePeriod.Daily,
      bars: 365,
    },
    {
      name: '候选集合只使用数据源声明的周期',
      main: KLinePeriod.Daily,
      available: [KLinePeriod.Min1, KLinePeriod.Hour4],
      window: 30 * 1440,
      budget: 6000,
      period: KLinePeriod.Hour4,
      bars: 180,
    },
    {
      name: '非标准规范周期也能按秒数参与候选',
      main: KLinePeriod.Min60,
      available: ['10', '45'],
      window: 8 * 1440,
      budget: 600,
      period: '45',
      bars: 256,
    },
  ])('$name', ({ main, available, window, budget, period, bars }) => {
    expect(resolveAutoDetail(main, available, window, budget)).toEqual({ period, bars })
  })

  it('能力集合没有满足下限的候选时显式失败', () => {
    expect(() => resolveAutoDetail(KLinePeriod.Daily, [KLinePeriod.Min1], 30 * 1440, 6000)).toThrow(
      TypeError,
    )
  })

  it('非法主图周期直接拒绝', () => {
    expect(() => resolveAutoDetail('4h', STANDARD, 60, 6000)).toThrow(TypeError)
  })
})
