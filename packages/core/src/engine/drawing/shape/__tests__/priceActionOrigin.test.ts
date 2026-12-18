/** 来源快照捕获：来源周期、形成时间、活动起点与 OHLC 的口径。 */
import { describe, expect, it } from 'vitest'
import { capturePriceActionOrigin, isPriceActionKind } from '../priceActionOrigin'

const DAY = 86_400_000
const START = Date.UTC(2026, 0, 5)

const daily = (timestamp: number, open: number, high: number, low: number, close: number) => ({
  timestamp,
  open,
  high,
  low,
  close,
})

describe('价格行为来源快照捕获', () => {
  it('识别三种价格行为种类', () => {
    expect(isPriceActionKind('fair-value-gap')).toBe(true)
    expect(isPriceActionKind('order-block')).toBe(true)
    expect(isPriceActionKind('liquidity')).toBe(true)
    expect(isPriceActionKind('trend-line')).toBe(false)
  })

  it('FVG 复用最近缺口口径，并记录左边界 K 线时间与中间 K 线后第二根的开盘时间', () => {
    const bars = [
      daily(START, 95, 100, 90, 98),
      daily(START + DAY, 105, 108, 102, 106), // 中间 K 线 index=1
      daily(START + 2 * DAY, 112, 118, 110, 116),
      daily(START + 3 * DAY, 115, 116, 109, 114), // activeFrom
      daily(START + 4 * DAY, 114, 115, 104, 110),
    ]
    // 锚点在左边界蜡烛（index=0）时，nearestGap 仍会搜索到实际缺口中间 K 线 index=1。
    const origin = capturePriceActionOrigin({
      kind: 'fair-value-gap',
      period: 'D',
      bars,
      anchorTime: START,
      params: {},
    })
    expect(origin).toEqual({
      kind: 'fair-value-gap',
      period: 'D',
      startTime: START,
      activeFrom: START + 3 * DAY,
      bull: true,
      top: 110,
      bottom: 100,
    })
    expect(
      capturePriceActionOrigin({
        kind: 'fair-value-gap',
        period: 'D',
        bars: bars.map((item) => ({ ...item, high: 105, low: 100, close: 102, open: 101 })),
        anchorTime: START + DAY,
      }),
    ).toBeNull()
  })

  it('FVG 在最后一根右边界蜡烛之后没有下一根时按步长外推 activeFrom', () => {
    const bars = [
      daily(START, 95, 100, 90, 98),
      daily(START + DAY, 105, 108, 102, 106),
      daily(START + 2 * DAY, 112, 118, 110, 116),
    ]
    const origin = capturePriceActionOrigin({
      kind: 'fair-value-gap',
      period: 'D',
      bars,
      anchorTime: START + DAY,
    })
    expect(origin).toMatchObject({ activeFrom: START + 3 * DAY, top: 110, bottom: 100 })
  })

  it('订单块与流动性保存来源信号 K 线 OHLC，活动起点为信号 K 线后一根', () => {
    const bars = [
      daily(START, 95, 100, 90, 98),
      daily(START + DAY, 120, 135, 90, 100), // 信号 K 线
      daily(START + 2 * DAY, 101, 104, 98, 103),
    ]
    const orderBlock = capturePriceActionOrigin({
      kind: 'order-block',
      period: '4h',
      bars,
      anchorTime: START + DAY,
      params: { range: 'wick' },
    })
    expect(orderBlock).toEqual({
      kind: 'order-block',
      period: '4h',
      startTime: START + DAY,
      activeFrom: START + 2 * DAY,
      open: 120,
      high: 135,
      low: 90,
      close: 100,
    })
    const liquidity = capturePriceActionOrigin({
      kind: 'liquidity',
      period: '4h',
      bars,
      anchorTime: START + DAY,
      params: { side: 'low' },
    })
    expect(liquidity).toEqual({
      kind: 'liquidity',
      period: '4h',
      startTime: START + DAY,
      activeFrom: START + 2 * DAY,
      open: 120,
      high: 135,
      low: 90,
      close: 100,
    })
  })

  it('最后一根信号 K 线按周期定义外推 activeFrom', () => {
    const bars = [daily(START, 120, 135, 90, 100)]
    const origin = capturePriceActionOrigin({
      kind: 'order-block',
      period: 'D',
      bars,
      anchorTime: START,
    })
    expect(origin).toMatchObject({ startTime: START, activeFrom: START + DAY })
  })

  it('空序列、未来锚点或无 K 线可定位时返回 null，让调用方保留旧回退', () => {
    const bars = [daily(START, 120, 135, 90, 100), daily(START + DAY, 101, 104, 98, 103)]
    expect(
      capturePriceActionOrigin({
        kind: 'order-block',
        period: 'D',
        bars: [],
        anchorTime: START,
      }),
    ).toBeNull()
    expect(
      capturePriceActionOrigin({
        kind: 'liquidity',
        period: 'D',
        bars,
        anchorTime: START + 5 * DAY,
      }),
    ).toBeNull()
    expect(
      capturePriceActionOrigin({
        kind: 'order-block',
        period: 'D',
        bars,
        anchorTime: Number.NaN,
      }),
    ).toBeNull()
  })
})
