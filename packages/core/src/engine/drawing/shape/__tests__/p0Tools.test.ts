/** P0 工具：测量框、多空计划与斐波那契扩展。 */

import { describe, expect, it } from 'vitest'
import {
  createDrawingComputeContext,
  createLinearProjection,
  createResolvedDrawing,
} from '../../__tests__/helpers/drawingTestKit'
import { migrateDrawingParams } from '../../index'
import { requireDrawingType } from '../../shape/registry'
import type { DrawingProjection, ShapeGeometry } from '../../shape/types'
import type { DrawingKind, PointDrawingAnchor, ResolvedDrawingAnchor } from '../../types'

const HOUR = 3_600_000

/** 取某个比例对应的档位线段。 */
function levelSegment(geometry: ShapeGeometry | null, ratio: number) {
  return geometry?.segments?.find((segment) => segment.labelTarget === `level:${ratio}`)
}

/** 对数价格轴投影：价格空间为 'log'，y = 400 − 100·log10(price)。 */
const logProjection = (): DrawingProjection =>
  createDrawingComputeContext(
    (anchor) => ({
      x: anchor.index * 10,
      y: 400 - 100 * Math.log10(Math.max(anchor.price ?? 1, 1)),
    }),
    'log',
  )

/** 对数价格空间、y 直接等于价格：把档位价当断言值读回。 */
const logSpaceProjection = (): DrawingProjection =>
  createDrawingComputeContext(
    (anchor) => ({
      x: anchor.index * 10,
      y: anchor.price ?? 0,
    }),
    'log',
  )

describe('date-price-range', () => {
  it('输出方向填充、价格差、K 线数与自然时长', () => {
    const geometry = requireDrawingType('date-price-range').geometry(
      createResolvedDrawing('date-price-range', [
        { id: 'a', type: 'point', index: 0, time: 0, price: 100 },
        { id: 'b', type: 'point', index: 10, time: 10 * HOUR, price: 110 },
      ]),
      createLinearProjection(),
    )
    expect(geometry?.areas).toHaveLength(1)
    expect(geometry?.outlines).toHaveLength(1)
    expect(geometry?.texts?.map((text) => text.value)).toEqual([
      '+10.00 (+10.00%)',
      '10 根K线 · 10小时',
    ])
    expect(geometry?.priceRange).toEqual({ min: 100, max: 110 })
  })

  it('参数可以单独关闭价格或时间读数', () => {
    const anchors: ResolvedDrawingAnchor[] = [
      { id: 'a', type: 'point', index: 0, time: 0, price: 100 },
      { id: 'b', type: 'point', index: 3, time: 3 * HOUR, price: 90 },
    ]
    const geometry = requireDrawingType('date-price-range').geometry(
      createResolvedDrawing('date-price-range', anchors, { showPrice: false, showDate: true }),
      createLinearProjection(),
    )
    expect(geometry?.texts?.map((text) => text.value)).toEqual(['3 根K线 · 3小时'])
  })
})

describe('position', () => {
  const entry: PointDrawingAnchor = {
    id: 'entry',
    type: 'point',
    time: 1_000,
    price: 100,
  }
  const stop: PointDrawingAnchor = {
    id: 'stop',
    type: 'point',
    time: 2_000,
    price: 95,
  }
  const target: PointDrawingAnchor = {
    id: 'target',
    type: 'point',
    time: 2_000,
    price: 110,
  }
  const resolved = (anchor: PointDrawingAnchor, index: number): ResolvedDrawingAnchor => ({
    ...anchor,
    index,
  })

  it('两个输入锚点派生 1:2 的 stop，并落在 target 时间上', () => {
    const spec = requireDrawingType('position').anchorSpec()
    expect(spec.inputs.map((slot) => slot.storage)).toEqual(['point', 'point'])
    expect(spec.slots.map((slot) => slot.storage)).toEqual(['point', 'point', 'point'])
    const next = spec.materialize([entry, target], () => 'generated')
    expect(next).toHaveLength(3)
    expect(next[1]).toMatchObject({ id: 'generated', type: 'point', time: 2_000, price: 95 })
  })

  it('做空时 stop 镜像到 entry 上方', () => {
    const spec = requireDrawingType('position').anchorSpec()
    const next = spec.materialize([entry, { ...target, price: 90 }], () => 'generated')
    expect(next[1]).toMatchObject({ price: 105 })
  })

  it('拖 target 时镜像 stop；拖 stop 或 entry 时镜像 target', () => {
    const shape = requireDrawingType('position')
    const targetMoved = [{ ...entry }, { ...stop }, { ...target, price: 90 }]
    shape.constrainAnchorDrag?.(2, targetMoved)
    expect(targetMoved[1]?.price).toBe(105)
    expect(targetMoved[2]?.price).toBe(90)

    const stopMoved = [{ ...entry }, { ...stop, price: 105 }, { ...target }]
    shape.constrainAnchorDrag?.(1, stopMoved)
    expect(stopMoved[1]?.price).toBe(105)
    expect(stopMoved[2]?.price).toBe(90)

    const entryMoved = [{ ...entry, price: 110 }, { ...stop }, { ...target, price: 105 }]
    shape.constrainAnchorDrag?.(0, entryMoved)
    expect(entryMoved[1]?.price).toBe(95)
    expect(entryMoved[2]?.price).toBe(115)
  })

  it('stop 的时间归 target 所有，箱体横向范围只由 entry 与 target 决定', () => {
    const spec = requireDrawingType('position').anchorSpec()
    expect(spec.slots.map((slot) => slot.free)).toEqual(['both', 'both', 'both'])
    expect(spec.slots[1]?.sharedWith?.time).toBe('target')
    const geometry = requireDrawingType('position').geometry(
      createResolvedDrawing('position', [
        resolved(entry, 0),
        resolved(stop, 20),
        resolved(target, 10),
      ]),
      createLinearProjection(),
    )
    // stop 的时间不参与横向范围，三条水平线都只覆盖 entry ↔ target。
    expect(geometry?.segments?.map((segment) => [segment.a.x, segment.b.x])).toEqual([
      [0, 100],
      [0, 100],
      [0, 100],
    ])
  })

  it('输出风险/收益区域、R:R 与方向无关的目标/止损读数', () => {
    const geometry = requireDrawingType('position').geometry(
      createResolvedDrawing('position', [
        resolved(entry, 0),
        resolved(stop, 10),
        resolved(target, 10),
      ]),
      createLinearProjection(),
    )
    expect(geometry?.areas).toHaveLength(2)
    expect(geometry?.texts?.map((text) => text.value)).toEqual([
      'LONG · R:R 2.00',
      '亏损 100.00 · 数量 20.00',
      'Target +10.00% @ 110.00',
      'Stop -5.00% @ 95.00',
    ])
  })
})

describe('fibonacci extensions', () => {
  const twoPoints: ResolvedDrawingAnchor[] = [
    { id: 'a', type: 'point', index: 0, price: 100 },
    { id: 'b', type: 'point', index: 10, price: 110 },
  ]

  it('导入旧 number[] 档位时在边界迁移为 level 对象', () => {
    const params = migrateDrawingParams('fib-retracement', { levels: [0, 0.5] })
    const levels = Array.isArray(params.levels) ? params.levels : []
    expect(levels).toHaveLength(2)
    expect(levels[0]).toMatchObject({ ratio: 0, enabled: true })
    const geometry = requireDrawingType('fib-retracement').geometry(
      createResolvedDrawing('fib-retracement', twoPoints, params),
      createLinearProjection(),
    )
    expect(geometry?.segments).toHaveLength(2)
    expect(geometry?.texts?.map((text) => text.value)).toEqual(['0 (100.00)', '0.5 (105.00)'])
  })

  it('几何层拒绝未经迁移的旧 number[] 档位', () => {
    expect(() =>
      requireDrawingType('fib-retracement').geometry(
        createResolvedDrawing('fib-retracement', twoPoints, { levels: [0, 0.5] }),
        createLinearProjection(),
      ),
    ).toThrow(/must be an object/)
  })

  it('二点扩展的 0%/100% 档位线穿过两个锚点，且不再向右延伸', () => {
    const geometry = requireDrawingType('fib-extension').geometry(
      createResolvedDrawing('fib-extension', twoPoints),
      createLinearProjection(),
    )
    // projection: index i → x = i*10，price p → y = 200 − p。
    expect(levelSegment(geometry, 0)?.a).toEqual({ x: 0, y: 100 })
    expect(levelSegment(geometry, 0)?.b).toEqual({ x: 100, y: 100 })
    expect(levelSegment(geometry, 1)?.a).toEqual({ x: 0, y: 90 })
    expect(levelSegment(geometry, 1)?.b).toEqual({ x: 100, y: 90 })
    expect(geometry?.segments?.every((segment) => segment.extend === undefined)).toBe(true)
    expect(geometry?.priceRange?.max).toBeGreaterThan(110)
  })

  it('锚点顺序反过来时，0%/100% 档位线仍然穿过锚点', () => {
    const reversed: ResolvedDrawingAnchor[] = [
      { id: 'a', type: 'point', index: 10, price: 110 },
      { id: 'b', type: 'point', index: 0, price: 100 },
    ]
    const geometry = requireDrawingType('fib-extension').geometry(
      createResolvedDrawing('fib-extension', reversed),
      createLinearProjection(),
    )
    // 0% 在第一个锚点（x=100, y=90），100% 在第二个锚点（x=0, y=100）。
    expect(levelSegment(geometry, 0)?.b).toEqual({ x: 100, y: 90 })
    expect(levelSegment(geometry, 1)?.a).toEqual({ x: 0, y: 100 })
  })

  it('对数投影下 0.5 档取几何平均，屏幕 Y 仍走 yOf(price)', () => {
    const anchors: ResolvedDrawingAnchor[] = [
      { id: 'a', type: 'point', index: 0, price: 10 },
      { id: 'b', type: 'point', index: 10, price: 1000 },
    ]
    const geometry = requireDrawingType('fib-extension').geometry(
      createResolvedDrawing('fib-extension', anchors),
      logProjection(),
    )
    const half = levelSegment(geometry, 0.5)
    // 10 与 1000 的几何平均是 100；对数轴上它正好落在两端屏幕 Y 的中点。
    expect(half?.a.y).toBeCloseTo(logProjection().yOf(100), 6)
    const screenMid = (logProjection().yOf(10) + logProjection().yOf(1000)) / 2
    expect(half?.a.y).toBeCloseTo(screenMid, 6)
  })

  it('对数空间下二点工具 0%/100% 落在锚点，0.5 档是两锚点的几何平均', () => {
    const geometry = requireDrawingType('fib-extension').geometry(
      createResolvedDrawing('fib-extension', [
        { id: 'a', type: 'point', index: 0, price: 10 },
        { id: 'b', type: 'point', index: 10, price: 1000 },
      ]),
      logSpaceProjection(),
    )
    expect(levelSegment(geometry, 0)?.a.y).toBeCloseTo(10, 9)
    expect(levelSegment(geometry, 1)?.a.y).toBeCloseTo(1000, 9)
    expect(levelSegment(geometry, 0.5)?.a.y).toBeCloseTo(Math.sqrt(10 * 1000), 9)
  })

  it('对数空间下趋势扩展按 C × (B/A)^ratio 插值，100% 档与 TradingView 一致', () => {
    // 锚点取自对数轴截图反解：A=127171.75、B=60417.05、C=87397。
    const anchors: ResolvedDrawingAnchor[] = [
      { id: 'a', type: 'point', index: 0, price: 127171.75 },
      { id: 'b', type: 'point', index: 5, price: 60417.05 },
      { id: 'c', type: 'point', index: 10, price: 87397 },
    ]
    const geometry = requireDrawingType('fib-extension-trend').geometry(
      createResolvedDrawing('fib-extension-trend', anchors),
      logSpaceProjection(),
    )
    // 0% 恒为 C；100% = C·B/A = 41520.77，与 TradingView 读数相差在 0.2% 以内。
    expect(levelSegment(geometry, 0)?.a.y).toBeCloseTo(87397, 6)
    for (const { ratio, price } of [
      { ratio: 1, price: 41520.77 },
      { ratio: 0.618, price: 55174.66 },
      { ratio: 0.5, price: 60239.45 },
    ]) {
      const actual = levelSegment(geometry, ratio)?.a.y ?? Number.NaN
      expect(Math.abs(actual - price) / price).toBeLessThan(0.002)
    }
  })

  it('趋势扩展在线性轴按 C + ratio × (B - A) 投影，档位线覆盖三个锚点', () => {
    const anchors: ResolvedDrawingAnchor[] = [
      { id: 'a', type: 'point', index: 0, price: 100 },
      { id: 'b', type: 'point', index: 5, price: 110 },
      { id: 'c', type: 'point', index: 10, price: 105 },
    ]
    const geometry = requireDrawingType('fib-extension-trend').geometry(
      createResolvedDrawing('fib-extension-trend', anchors),
      createLinearProjection(),
    )
    // 0% 在 C（x=100, y=95），线横跨三个锚点的 x 范围。
    expect(levelSegment(geometry, 0)?.a).toEqual({ x: 0, y: 95 })
    expect(levelSegment(geometry, 0)?.b).toEqual({ x: 100, y: 95 })
    expect(geometry?.segments?.every((segment) => segment.extend === undefined)).toBe(true)
    expect(geometry?.priceRange?.max).toBeCloseTo(131.18, 6)
  })

  it.each([
    { kind: 'fib-retracement' as const, anchors: twoPoints },
    { kind: 'fib-extension' as const, anchors: twoPoints },
    {
      kind: 'fib-extension-trend' as const,
      anchors: [
        { id: 'a', type: 'point', index: 0, price: 100 },
        { id: 'b', type: 'point', index: 5, price: 110 },
        { id: 'c', type: 'point', index: 10, price: 105 },
      ] satisfies ResolvedDrawingAnchor[],
    },
  ])('$kind 使用小数比例 + 价格，并在相邻档位之间填充', ({ kind, anchors }) => {
    const type = requireDrawingType(kind)
    const defaults = type.params.defaults()
    const levels = (Array.isArray(defaults.levels) ? defaults.levels : [])
      .filter((level) => level.enabled)
      .sort((a, b) => a.ratio - b.ratio)
    const geometry = type.geometry(
      createResolvedDrawing(kind, [...anchors]),
      createLinearProjection(),
    )
    // 比例与价格都不带百分号，格式为 `0.618 (105.00)`。
    expect(geometry?.texts?.every((text) => !text.value.includes('%'))).toBe(true)
    expect(geometry?.texts?.[0]?.value).toMatch(/^-?\d+(?:\.\d+)? \(\d+\.\d{2}\)$/)
    // 相邻档位之间各一块填充，颜色取较高 ratio 档位，横向与档位线同宽。
    expect(geometry?.areas).toHaveLength(levels.length - 1)
    expect(geometry?.areas?.map((area) => area.style?.fill)).toEqual(
      levels.slice(1).map((level) => level.color),
    )
    for (const area of geometry?.areas ?? []) {
      expect(area.points.map((point) => point.x)).toEqual([0, 100, 100, 0])
    }
  })
})
