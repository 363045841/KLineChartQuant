/** 自动明细周期：下限表与根数预算的选档规则。 */
import { describe, expect, it } from 'vitest'

import { KLinePeriod } from '@/data/provider/types.js'
import { resolveAutoDetail } from '../impl/autoDetail.js'

describe('resolveAutoDetail', () => {
  it.each([
    {
      name: '预算够时 5 分钟主图保 1 分钟明细，完整覆盖 8 个会话',
      main: KLinePeriod.Min5,
      window: 8 * 1440,
      budget: 20000,
      period: KLinePeriod.Min1,
      bars: 11520,
    },
    {
      name: '预算不足时按 TV 原则加粗明细，不压缩期数',
      main: KLinePeriod.Min5,
      window: 8 * 1440,
      budget: 6000,
      period: KLinePeriod.Min5,
      bars: 2304,
    },
    {
      name: '15 分钟主图同样按预算选档',
      main: KLinePeriod.Min15,
      window: 8 * 1440,
      budget: 6000,
      period: KLinePeriod.Min5,
      bars: 2304,
    },
    {
      name: '1 分钟主图只能用 1 分钟',
      main: KLinePeriod.Min1,
      window: 1440,
      budget: 6000,
      period: KLinePeriod.Min1,
      bars: 1440,
    },
    {
      name: '1 小时主图下限是 5 分钟',
      main: KLinePeriod.Min60,
      window: 8 * 1440,
      budget: 6000,
      period: KLinePeriod.Min5,
      bars: 2304,
    },
    {
      name: '日线下限 1 小时，30 天窗口不超预算',
      main: KLinePeriod.Daily,
      window: 30 * 1440,
      budget: 6000,
      period: KLinePeriod.Min60,
      bars: 720,
    },
    {
      name: '日线窗口过大时按预算加粗到 4 小时',
      main: KLinePeriod.Daily,
      window: 400 * 1440,
      budget: 6000,
      period: KLinePeriod.Hour4,
      bars: 2400,
    },
    {
      name: '周线下限 4 小时',
      main: KLinePeriod.Weekly,
      window: 90 * 1440,
      budget: 6000,
      period: KLinePeriod.Hour4,
      bars: 540,
    },
    {
      name: '月线直接日线明细',
      main: KLinePeriod.Monthly,
      window: 365 * 1440,
      budget: 6000,
      period: KLinePeriod.Daily,
      bars: 365,
    },
    {
      name: '季线同样落到日线明细',
      main: KLinePeriod.Quarterly,
      window: 365 * 1440,
      budget: 6000,
      period: KLinePeriod.Daily,
      bars: 365,
    },
    {
      name: '年线同样落到日线明细',
      main: KLinePeriod.Yearly,
      window: 365 * 1440,
      budget: 6000,
      period: KLinePeriod.Daily,
      bars: 365,
    },
  ])('$name', ({ main, window, budget, period, bars }) => {
    expect(resolveAutoDetail(main, window, budget)).toEqual({ period, bars })
  })

  it('拒绝无法作为明细的主图周期', () => {
    // @ts-expect-error 非 K 线周期没有分钟语义，必须在解析阶段被拒绝
    expect(() => resolveAutoDetail('tick', 60, 6000)).toThrow()
  })
})
