/**
 * 命中路径的颜色边界：带主题 Token 的图元在命中检测时也必须先解析颜色。
 *
 * 回归：放大镜的周期 chip 会对描边色做 alpha 合成，未解析的 `@token:` 会抛错。
 */

import type { KLineData } from '@/foundation/types/price.js'
import { describe, expect, it } from 'vitest'
import { createDrawingObject, createDrawingViewportPort } from '../../__tests__/helpers/drawingTestKit.js'
import { HitTester } from '../impl/HitTester.js'

/** 8 根 K 线；时间与逻辑下标一一对应（下标 i → 时间 i*1000）。 */
const BARS: readonly KLineData[] = Array.from({ length: 8 }, (_, index) => ({
  timestamp: index * 1_000,
  open: 100,
  high: 110,
  low: 90,
  close: 100,
  volume: 10,
}))

/** 放大镜夹具：样式与参数全部使用主题 Token，覆盖未解析颜色的路径。 */
const MAGNIFIER = createDrawingObject({
  id: 'magnifier',
  kind: 'magnifier',
  anchors: [
    { id: 'a', type: 'point', time: 0, price: 100 },
    { id: 'b', type: 'point', time: 7_000, price: 60 },
  ],
  params: {
    timeframe: 'auto',
    upColor: '@token:candleUpBody',
    downColor: '@token:candleDownBody',
  },
  style: {
    stroke: '@token:foreground',
    fill: '@token:chartBackground',
    textColor: '@token:text.secondary',
  },
})

/** 命中路径使用的视口：横轴 10px/根，纵轴 y = 200 - price。 */
function createPort() {
  return createDrawingViewportPort({
    getData: () => BARS,
    getDrawingData: () => BARS,
    getLogicalIndexAtTimestamp: (timestamp) => timestamp / 1_000,
    getDrawingTimestampAtLogicalIndex: (index) => index * 1_000,
    getXAtLogicalIndex: (index) => index * 10,
  })
}

describe('HitTester 颜色边界', () => {
  it('选中放大镜时解析 Token 后仍能命中 chip', () => {
    const control = new HitTester().findControl(
      10,
      125,
      [MAGNIFIER],
      createPort(),
      new Set([MAGNIFIER.id]),
    )
    expect(control).toMatchObject({
      drawingId: 'magnifier',
      controlId: 'timeframe',
      rect: { x: 4, y: 119, width: 46, height: 17 },
    })
  })

  it('命中图元本体不因未解析颜色抛错', () => {
    const hit = new HitTester().hitTest(35, 120, [MAGNIFIER], createPort(), new Set([MAGNIFIER.id]))
    expect(hit?.drawing.id).toBe('magnifier')
  })
})
