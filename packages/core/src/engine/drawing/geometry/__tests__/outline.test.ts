/** 轮廓采样测试：曲线几何只有一份，绘制与命中共享同一份点集。 */

import { describe, expect, it } from 'vitest'
import type { Point } from '@/foundation/geometry/index.js'
import {
  arcOutline,
  circleOutline,
  curveOutline,
  ellipseOutline,
  rotatedRectOutline,
} from '../impl/outline'

/** 点集的包围盒，用于断言采样没有越界。 */
function bounds(points: readonly Point[]): {
  left: number
  right: number
  top: number
  bottom: number
} {
  return {
    left: Math.min(...points.map((point) => point.x)),
    right: Math.max(...points.map((point) => point.x)),
    top: Math.min(...points.map((point) => point.y)),
    bottom: Math.max(...points.map((point) => point.y)),
  }
}

/** 采样点不必正好落在 90° 轴上，允许不到一个采样步长的误差。 */
function expectBounds(
  actual: { left: number; right: number; top: number; bottom: number },
  expected: { left: number; right: number; top: number; bottom: number },
): void {
  expect(actual.left).toBeCloseTo(expected.left, 0)
  expect(actual.right).toBeCloseTo(expected.right, 0)
  expect(actual.top).toBeCloseTo(expected.top, 0)
  expect(actual.bottom).toBeCloseTo(expected.bottom, 0)
}

describe('shape outline sampling', () => {
  it('椭圆采样贴合外接框并返回足够多的点', () => {
    const points = ellipseOutline({ x: 0, y: 0 }, { x: 200, y: 100 })
    expect(points.length).toBeGreaterThan(24)
    expectBounds(bounds(points), { left: 0, right: 200, top: 0, bottom: 100 })
  })

  it('圆按圆心与边点的屏幕距离取半径', () => {
    const points = circleOutline({ x: 10, y: 10 }, { x: 40, y: 10 })
    expectBounds(bounds(points), { left: -20, right: 40, top: -20, bottom: 40 })
  })

  it('圆弧从弦起点到弦终点，拱高由拱顶锚点决定', () => {
    const points = arcOutline({ x: 0, y: 100 }, { x: 100, y: 100 }, { x: 50, y: 20 })
    expect(points[0]?.x).toBeCloseTo(0)
    expect(points[0]?.y).toBeCloseTo(100)
    expect(points.at(-1)?.x).toBeCloseTo(100)
    expect(points.at(-1)?.y).toBeCloseTo(100)
    expect(Math.min(...points.map((point) => point.y))).toBeCloseTo(20, 1)
  })

  it('曲线经过起终点，控制点决定弯曲方向', () => {
    const points = curveOutline({ x: 0, y: 100 }, { x: 100, y: 100 }, { x: 50, y: 0 })
    expect(points[0]).toEqual({ x: 0, y: 100 })
    expect(points.at(-1)).toEqual({ x: 100, y: 100 })
    expect(Math.min(...points.map((point) => point.y))).toBeCloseTo(50, 1)
  })

  it('旋转矩形四角由基线与宽度决定', () => {
    const points = rotatedRectOutline({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 50 })
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ])
  })

  it('退化坐标返回空轮廓', () => {
    expect(circleOutline({ x: 0, y: 0 }, { x: 0, y: 0 })).toEqual([])
    expect(ellipseOutline({ x: 0, y: 0 }, { x: 0, y: 100 })).toEqual([])
  })
})
