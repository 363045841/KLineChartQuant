/** 带来源快照的价格行为几何：跨周期保持固定区间，事件由当前周期后续 K 线确认。 */

import type { PriceActionOrigin } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import type { KLineData } from '@/foundation/types/price'
import {
  createLinearProjection,
  createResolvedDrawing,
} from '../../__tests__/helpers/drawingTestKit'
import { requireDrawingType } from '../../index'
import type { ResolvedDrawingObject } from '../../types'
import { resolveShapeGeometry } from '../base'
import { capturePriceActionOrigin } from '../priceActionOrigin'
import type { DrawingProjection } from '../types'

const HOUR = 3_600_000
const FOUR_HOURS = 4 * HOUR
const DAY = 24 * HOUR
const START = Date.UTC(2026, 0, 5)
const SERIES_START = START - DAY

const daily = (timestamp: number, open: number, high: number, low: number, close: number) => ({
  timestamp,
  open,
  high,
  low,
  close,
})

const fourHour = (
  index: number,
  values: Partial<Pick<KLineData, 'open' | 'high' | 'low' | 'close'>> = {},
): KLineData => ({
  timestamp: SERIES_START + index * FOUR_HOURS,
  open: 108,
  high: 119,
  low: 105,
  close: 110,
  ...values,
})

/** 当前 4h 周期：数据从日线来源前一天开始，时间到连续槽位按 4h 换算。 */
function projection(bars: readonly KLineData[]): DrawingProjection {
  const first = bars[0]!.timestamp
  return {
    ...createLinearProjection(),
    plotWidth: 2000,
    seriesData: bars,
    timeToIndex: (timestamp) => (timestamp - first) / FOUR_HOURS,
  }
}

function withOrigin(
  drawing: ResolvedDrawingObject,
  origin: PriceActionOrigin,
): ResolvedDrawingObject {
  return { ...drawing, priceActionOrigin: origin }
}

function capture(
  kind: 'fair-value-gap' | 'order-block' | 'liquidity',
  bars: ReturnType<typeof daily>[],
  anchorTime: number,
): PriceActionOrigin {
  const origin = capturePriceActionOrigin({ kind, period: 'D', bars, anchorTime, params: {} })
  if (!origin) throw new Error('来源快照未捕获')
  return origin
}

describe('价格行为来源快照几何', () => {
  it('日线 FVG 切到 4h 后保持日线上下沿，测试/50% 由 4h K 线确认且不提前', () => {
    const source = [
      daily(START, 95, 100, 90, 98),
      daily(START + DAY, 105, 108, 102, 106),
      daily(START + 2 * DAY, 112, 118, 110, 116),
      daily(START + 3 * DAY, 115, 116, 109, 114),
      daily(START + 4 * DAY, 114, 115, 104, 110),
    ]
    const origin = capture('fair-value-gap', source, START + DAY)
    expect(origin).toMatchObject({
      top: 110,
      bottom: 100,
      startTime: START,
      activeFrom: START + 3 * DAY,
    })
    const bars = Array.from({ length: 60 }, (_, index) =>
      fourHour(index, { high: 140, low: 130, close: 135 }),
    )
    // 形成完成前的 4h K 线已经深入缺口，不能提前触发事件。
    bars[7] = fourHour(7, { high: 130, low: 104, close: 120 })
    bars[8] = fourHour(8, { high: 130, low: 99, close: 98 })
    // activeFrom 之后的第一根 K 线测试上沿，第二根触及 50%。
    bars[24] = fourHour(24, { high: 125, low: 109, close: 115 })
    bars[25] = fourHour(25, { high: 120, low: 104, close: 110 })
    const drawing = withOrigin(
      createResolvedDrawing('fair-value-gap', [{ id: 'a', type: 'point', index: 24, price: 115 }], {
        extend: 'half',
        inverse: false,
        fade: false,
        border: true,
        midline: true,
        upColor: '#26a69a',
        downColor: '#ef5350',
      }),
      origin,
    )
    const geometry = resolveShapeGeometry(
      requireDrawingType('fair-value-gap'),
      drawing,
      projection(bars),
    )
    expect(geometry?.areas?.[0]?.points).toEqual([
      { x: 55, y: 90 },
      { x: 255, y: 90 },
      { x: 255, y: 100 },
      { x: 55, y: 100 },
    ])
    expect(geometry?.areas?.[0]?.style?.fill).toBe('#26a69a')
    expect(requireDrawingType('fair-value-gap').extent(drawing)).toEqual({ start: null, end: null })
  })

  it('FVG 回补后反转沿用快照区间在当前周期确认', () => {
    const source = [
      daily(START, 95, 100, 90, 98),
      daily(START + DAY, 105, 108, 102, 106),
      daily(START + 2 * DAY, 112, 118, 110, 116),
      daily(START + 3 * DAY, 115, 116, 109, 114),
    ]
    const origin = capture('fair-value-gap', source, START + DAY)
    const bars = Array.from({ length: 60 }, (_, index) =>
      fourHour(index, { high: 140, low: 130, close: 135 }),
    )
    bars[24] = fourHour(24, { high: 120, low: 100, close: 102 })
    bars[25] = fourHour(25, { high: 103, low: 95, close: 97 })
    const drawing = withOrigin(
      createResolvedDrawing('fair-value-gap', [{ id: 'a', type: 'point', index: 24, price: 102 }], {
        extend: 'filled',
        inverse: true,
        fade: false,
        border: false,
        midline: false,
        upColor: '#26a69a',
        downColor: '#ef5350',
      }),
      origin,
    )
    const geometry = resolveShapeGeometry(
      requireDrawingType('fair-value-gap'),
      drawing,
      projection(bars),
    )
    expect(geometry?.areas).toHaveLength(2)
    expect(geometry?.areas?.[0]?.style?.fill).toBe('#26a69a')
    expect(geometry?.areas?.[1]?.style?.fill).toBe('#ef5350')
    // 基础区域结束于回补 K 线 24 的右缘（x=245）。
    expect(geometry?.areas?.[0]?.points[1]).toEqual({ x: 245, y: 90 })
  })

  it('日线订单块切到 4h 后保留固定区间，破坏由 4h K 线确认并可切回影线区间', () => {
    const source = [
      daily(START, 100, 105, 95, 102),
      daily(START + DAY, 101, 106, 96, 104),
      daily(START + 2 * DAY, 120, 135, 90, 100), // 信号 K 线
      daily(START + 3 * DAY, 101, 104, 98, 103),
    ]
    const origin = capture('order-block', source, START + 2 * DAY)
    const bars = Array.from({ length: 60 }, (_, index) =>
      fourHour(index, { high: 140, low: 125, close: 135 }),
    )
    bars[20] = fourHour(20, { high: 110, low: 95, close: 90 }) // 信号日内部的提前破坏，必须忽略
    bars[24] = fourHour(24, { high: 140, low: 125, close: 135 }) // 离开区间
    bars[25] = fourHour(25, { high: 134, low: 118, close: 128 }) // 测试上沿
    bars[26] = fourHour(26, { high: 120, low: 95, close: 90 }) // 50% + 收盘破坏
    const params = {
      range: 'body',
      extend: 'broken',
      breaker: false,
      fade: false,
      border: true,
      midline: false,
      upColor: '#26a69a',
      downColor: '#ef5350',
    }
    const drawing = withOrigin(
      createResolvedDrawing(
        'order-block',
        [{ id: 'a', type: 'point', index: 24, price: 90 }],
        params,
      ),
      origin,
    )
    const body = resolveShapeGeometry(requireDrawingType('order-block'), drawing, projection(bars))
    expect(body?.areas?.[0]?.points).toEqual([
      { x: 175, y: 80 },
      { x: 265, y: 80 },
      { x: 265, y: 100 },
      { x: 175, y: 100 },
    ])
    const wick = resolveShapeGeometry(
      requireDrawingType('order-block'),
      { ...drawing, params: { ...params, range: 'wick', extend: 'always' } },
      projection(bars),
    )
    expect(wick?.areas?.[0]?.points).toEqual([
      { x: 175, y: 65 },
      { x: 2000, y: 65 },
      { x: 2000, y: 110 },
      { x: 175, y: 110 },
    ])
    expect(drawing.priceActionOrigin).toBe(origin)
  })

  it('日线流动性切到 4h 后按快照重算 high/low 价位，扫单与突破由当前周期确认', () => {
    const source = [
      daily(START, 100, 105, 95, 102),
      daily(START + DAY, 101, 106, 96, 104),
      daily(START + 2 * DAY, 110, 120, 90, 115), // 信号 K 线
      daily(START + 3 * DAY, 101, 104, 98, 103),
    ]
    const origin = capture('liquidity', source, START + 2 * DAY)
    const bars = Array.from({ length: 60 }, (_, index) =>
      fourHour(index, { high: 118, low: 105, close: 110 }),
    )
    bars[20] = fourHour(20, { high: 126, low: 100, close: 118 }) // 提前扫单，必须忽略
    bars[24] = fourHour(24, { high: 126, low: 105, close: 118 }) // 扫单
    bars[25] = fourHour(25, { high: 119, low: 110, close: 119 })
    bars[26] = fourHour(26, { high: 122, low: 112, close: 122 }) // 收盘突破
    const params = {
      side: 'high',
      extend: 'swept',
      upColor: '#ab47bc',
      downColor: '#ab47bc',
    }
    const drawing = withOrigin(
      createResolvedDrawing(
        'liquidity',
        [{ id: 'a', type: 'point', index: 24, price: 118 }],
        params,
      ),
      origin,
    )
    const high = resolveShapeGeometry(requireDrawingType('liquidity'), drawing, projection(bars))
    expect(high?.segments?.[0]).toMatchObject({
      a: { x: 175, y: 80 },
      b: { x: 245, y: 80 },
      dashed: true,
      style: { stroke: '#ab47bc' },
    })
    // 同一份来源快照切到 low：价位取来源低点 90，扫单/突破按低点方向重评。
    const lowBars = Array.from({ length: 60 }, (_, index) =>
      fourHour(index, { high: 118, low: 105, close: 110 }),
    )
    lowBars[24] = fourHour(24, { high: 118, low: 86, close: 92 }) // 下影扫单
    lowBars[25] = fourHour(25, { high: 100, low: 88, close: 88 }) // 收盘跌破
    const low = resolveShapeGeometry(
      requireDrawingType('liquidity'),
      { ...drawing, params: { ...params, side: 'low', extend: 'broken' } },
      projection(lowBars),
    )
    expect(low?.segments?.[0]).toMatchObject({
      a: { x: 175, y: 110 },
      b: { x: 255, y: 110 },
      dashed: true,
      style: { stroke: '#ab47bc' },
    })
    expect(drawing.priceActionOrigin).toBe(origin)
  })

  it('旧图元没有来源快照时继续按当前周期 K 线重算并可回退', () => {
    const bars = Array.from({ length: 20 }, (_, index) => ({
      timestamp: index * 1000,
      open: 100 + index,
      high: 102 + index,
      low: 98 + index,
      close: 101 + index,
      volume: 100,
    }))
    bars[0] = { timestamp: 0, open: 95, high: 100, low: 90, close: 98, volume: 100 }
    bars[1] = { timestamp: 1000, open: 105, high: 108, low: 102, close: 106, volume: 100 }
    bars[2] = { timestamp: 2000, open: 112, high: 118, low: 110, close: 116, volume: 100 }
    bars[3] = { timestamp: 3000, open: 103, high: 105, low: 99, close: 101, volume: 100 }
    const drawing = createResolvedDrawing(
      'fair-value-gap',
      [{ id: 'a', type: 'point', index: 1, price: 100 }],
      { extend: 'filled', border: true, midline: true, upColor: '#0f0', downColor: '#f00' },
    )
    expect(drawing.priceActionOrigin).toBeUndefined()
    const geometry = resolveShapeGeometry(requireDrawingType('fair-value-gap'), drawing, {
      ...createLinearProjection(),
      seriesData: bars,
    })
    expect(geometry?.areas?.[0]?.points).toEqual([
      { x: -5, y: 90 },
      { x: 35, y: 90 },
      { x: 35, y: 100 },
      { x: -5, y: 100 },
    ])
    expect(requireDrawingType('fair-value-gap').extent(drawing)).toEqual({ start: 0, end: null })
  })
})
