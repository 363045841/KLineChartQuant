/** 固定区间成交量分布：数据派生网格、Vela 分桶/价值区规则与三条水平线。 */

import { describe, expect, it } from 'vitest'
import {
  DRAWING_DIRECTION_COLORS,
  withAlpha,
} from '@/foundation/tokens/index.js'
import { requireDrawingType } from '../../index'
import { createLinearProjection, createResolvedDrawing } from '../../__tests__/helpers/drawingTestKit'
import { resolveShapeGeometry } from '../base'
import { DRAWING_LINE_STYLE_OPTIONS } from '../style'
import {
  computeVolumeProfile,
  pointOfControl,
  valueAreaHigh,
  valueAreaLow,
  type VolumeProfileBar,
} from '../volumeProfile'

/** 四行测试区间：低点 8、高点 12，两行网格。 */
const BARS: readonly VolumeProfileBar[] = [
  { open: 10, high: 12, low: 8, close: 11, volume: 100 },
  { open: 11, high: 12, low: 9, close: 9, volume: 50 },
]

/** 平局用例：POC 行两侧成交量相等，价值区只能向下扩展。 */
const TIE_BARS: readonly VolumeProfileBar[] = [
  { open: 0.1, high: 0.2, low: 0, close: 0.2, volume: 15 },
  { open: 1.1, high: 1.2, low: 1, close: 1.2, volume: 20 },
  { open: 2.8, high: 3, low: 2.8, close: 3, volume: 15 },
]

/** 与 BARS 对应的屏幕数据；横轴 10px/根，价格轴 y = 200 - price。 */
const PERIOD = [
  { timestamp: 0, open: 10, high: 12, low: 8, close: 11, volume: 100 },
  { timestamp: 1_000, open: 11, high: 12, low: 9, close: 9, volume: 50 },
]

/** 两个只存时间的锚点；价格由分布自己算。 */
const VERTICAL_ANCHORS = [
  { id: 'start', type: 'vertical' as const, time: 0, index: 0 },
  { id: 'end', type: 'vertical' as const, time: 1_000, index: 1 },
]

/** 用统一投影解析分布几何；参数与锚点只声明用例关心的差异。 */
function geometryOf(
  params: Record<string, unknown> = {},
  anchors = VERTICAL_ANCHORS,
) {
  const projection = { ...createLinearProjection(), seriesData: PERIOD }
  return resolveShapeGeometry(
    requireDrawingType('fixed-range-vp'),
    createResolvedDrawing('fixed-range-vp', anchors, {
      rows: 2,
      valueAreaPct: 100,
      widthPct: 100,
      ...params,
    }),
    projection,
  )
}

describe('fixed range volume profile', () => {
  it('用区间内的 low/high 建网格，并把整根量计入 OHLC 命中的每一行', () => {
    const result = computeVolumeProfile(BARS, 2, 1, false)
    expect(result?.profile).toMatchObject({ min: 8, rowH: 2, poc: 0, vaFrom: 0, vaTo: 1 })
    expect(result?.profile.rows.map((row) => [row.price, row.up, row.down])).toEqual([
      [8, 100, 50],
      [10, 100, 50],
    ])
  })

  it.each([
    { name: '只覆盖 POC 行', bars: BARS, rows: 2, fraction: 0.5, vaFrom: 0, vaTo: 0, rowTotals: undefined },
    { name: '覆盖整段', bars: BARS, rows: 2, fraction: 1, vaFrom: 0, vaTo: 1, rowTotals: undefined },
    {
      name: '相邻行相等时向下吸收',
      bars: TIE_BARS,
      rows: 3,
      fraction: 0.7,
      vaFrom: 0,
      vaTo: 1,
      rowTotals: [15, 20, 15],
    },
  ])('价值区：$name', ({ bars, rows, fraction, vaFrom, vaTo, rowTotals }) => {
    const result = computeVolumeProfile(bars, rows, fraction, false)
    expect(result?.profile).toMatchObject({ vaFrom, vaTo })
    if (rowTotals !== undefined) {
      expect(result?.profile.rows.map((row) => row.up)).toEqual(rowTotals)
    }
  })

  it('发展线在最终网格上逐根累计，保留输入下标', () => {
    const result = computeVolumeProfile(BARS, 2, 1, true)
    expect(result?.developing?.poc.map((point) => point.index)).toEqual([0, 1])
    expect(result?.developing?.poc.map((point) => point.price)).toEqual([9, 9])
    expect(result?.developing?.vaHigh.map((point) => point.price)).toEqual([12, 12])
    expect(result?.developing?.vaLow.map((point) => point.price)).toEqual([8, 8])
  })

  it('区间内没有成交量时不生成几何', () => {
    expect(computeVolumeProfile([{ ...BARS[0]!, volume: 0 }], 2, 0.7, false)).toBeNull()
  })

  it('锚点只声明时间轴，手柄落在 POC 线两端', () => {
    const type = requireDrawingType('fixed-range-vp')
    expect(type.anchorSpec().inputs).toEqual([
      { role: 'start', free: 'x', storage: 'vertical' },
      { role: 'end', free: 'x', storage: 'vertical' },
    ])
    expect(type.axisLabels).toBe('time')

    const geometry = geometryOf()
    expect(geometry?.handles).toEqual([
      { point: { x: 0, y: 191 }, anchorIndex: 0 },
      { point: { x: 10, y: 191 }, anchorIndex: 1 },
    ])
    const reversed = geometryOf({}, [VERTICAL_ANCHORS[1]!, VERTICAL_ANCHORS[0]!])
    expect(reversed?.handles).toEqual([
      { point: { x: 0, y: 191 }, anchorIndex: 1 },
      { point: { x: 10, y: 191 }, anchorIndex: 0 },
    ])
  })

  it('锚点价格完全不参与几何', () => {
    const projection = { ...createLinearProjection(), seriesData: PERIOD }
    const pointAnchors = (prices: readonly [number, number]) => [
      { id: 'start', type: 'point' as const, time: 0, price: prices[0], index: 0 },
      { id: 'end', type: 'point' as const, time: 1_000, price: prices[1], index: 1 },
    ]
    const params = {}
    const baseline = resolveShapeGeometry(
      requireDrawingType('fixed-range-vp'),
      createResolvedDrawing('fixed-range-vp', pointAnchors([0, 1_000]), params),
      projection,
    )
    const shifted = resolveShapeGeometry(
      requireDrawingType('fixed-range-vp'),
      createResolvedDrawing('fixed-range-vp', pointAnchors([500, -500]), params),
      projection,
    )
    expect(shifted).toEqual(baseline)
  })

  it('直方图按 widthPct 缩放、左右贴边，并按价值区切换四色', () => {
    const left = geometryOf({ valueAreaPct: 50 })
    expect(left?.areas).toHaveLength(4)
    expect(left?.areas?.[0]?.points.map((point) => point.x)).toEqual([0, (100 / 150) * 10, (100 / 150) * 10, 0])
    expect(left?.areas?.[1]?.points.map((point) => point.x)).toEqual([(100 / 150) * 10, 10, 10, (100 / 150) * 10])
    expect(left?.areas?.[0]?.style?.fill).toBe(withAlpha(DRAWING_DIRECTION_COLORS.up, 0.75))
    expect(left?.areas?.[1]?.style?.fill).toBe(withAlpha(DRAWING_DIRECTION_COLORS.down, 0.75))
    expect(left?.areas?.[2]?.style?.fill).toBe(withAlpha(DRAWING_DIRECTION_COLORS.up, 0.4))
    expect(left?.areas?.[3]?.style?.fill).toBe(withAlpha(DRAWING_DIRECTION_COLORS.down, 0.4))
    expect(left?.priceRange).toEqual({ min: 8, max: 12 })

    const right = geometryOf({ widthPct: 50, side: 'right' })
    expect(right?.areas?.[0]?.points[0]?.x).toBe(5)
    expect(right?.areas?.[1]?.points[2]?.x).toBe(10)
    expect(
      right?.areas?.flatMap((area) => area.points).every((point) => point.x >= 5 && point.x <= 10),
    ).toBe(true)
  })

  it('VAH / VAL / POC 三条线各自消费开关、颜色与线型', () => {
    const geometry = geometryOf()
    expect(geometry?.segments?.map((segment) => segment.a.y)).toEqual([188, 192, 191])
    expect(geometry?.segments?.map((segment) => segment.a.x)).toEqual([0, 0, 0])
    expect(geometry?.segments?.map((segment) => segment.b.x)).toEqual([10, 10, 10])
    expect(geometry?.segments?.[0]?.style).toEqual({
      stroke: '@token:text.secondary',
      strokeStyle: 'solid',
    })
    expect(geometry?.segments?.[2]?.style).toEqual({
      stroke: '@token:foreground',
      strokeStyle: 'solid',
    })

    const hidden = geometryOf({ showVah: false, showVal: false })
    expect(hidden?.segments?.map((segment) => segment.a.y)).toEqual([191])

    const styled = geometryOf({ vahStyle: 'dashed', pocColor: '#123456' })
    expect(styled?.segments?.[0]?.style?.strokeStyle).toBe('dashed')
    expect(styled?.segments?.[2]?.style?.stroke).toBe('#123456')
  })

  it('发展线只在开关打开时输出，并跟随 POC / 价值区', () => {
    expect(geometryOf()?.outlines).toEqual([])

    const poc = geometryOf({ showDevelopingPoc: true })
    expect(poc?.outlines).toHaveLength(1)
    expect(poc?.outlines?.[0]?.points).toEqual([
      { x: 0, y: 191 },
      { x: 10, y: 191 },
    ])

    const valueArea = geometryOf({ showDevelopingVa: true })
    expect(valueArea?.outlines?.map((outline) => outline.points.map((point) => point.y))).toEqual([
      [188, 188],
      [192, 192],
    ])
  })

  it('设置面板暴露线宽与三条线的线型', () => {
    const fields = requireDrawingType('fixed-range-vp').settings().fields
    const paths = fields.map((field) => field.path)
    expect(fields.find((field) => field.path === 'params.vahStyle')).toMatchObject({
      kind: 'lineStyle',
      options: DRAWING_LINE_STYLE_OPTIONS,
    })
    expect(paths).toContain('style.strokeWidth')
    expect(paths).not.toContain('style.stroke')
  })
})
