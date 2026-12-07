/**
 * 放大镜：窗口声明、父 K 线格内细分、裁剪、像素列合并、状态提示与选中控件。
 *
 * 所有用例使用固定的线性投影与假快照，不访问行情服务。
 */

import type { PrimaryRendererType } from '@/engine/chartModel/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import { describe, expect, it } from 'vitest'
import { createLinearProjection, createResolvedDrawing } from '../../__tests__/helpers/drawingTestKit.js'
import type { DrawingSeriesState } from '../../data/types.js'
import type { DrawingProjection, ShapeGeometry } from '../types.js'
import { MagnifierType } from '../magnifier.js'
import type { ResolvedDrawingAnchor } from '../../types.js'

const HOUR = 3_600_000
const QUARTER = 900_000

/** 图表 K 线：每根一小时，索引即时间戳。 */
const CHART_BARS: readonly KLineData[] = Array.from({ length: 10 }, (_, index) => ({
  timestamp: index * HOUR,
  open: 10,
  high: 12,
  low: 8,
  close: 10,
  volume: 100,
}))

/** 四根一刻钟子 bar 组成一根图表 K 线。 */
function quarterlyBars(parents: ReadonlyArray<number>): KLineData[] {
  return parents.flatMap((parent) =>
    Array.from({ length: 4 }, (_, index) => ({
      timestamp: parent * HOUR + index * QUARTER,
      open: 10 + index,
      high: 11 + index,
      low: 9 + index,
      close: 10 + index,
      volume: 100,
    })),
  )
}

/** 由锚点下标与价格构造两个角锚点；价格 y = 200 - price。 */
function anchors(left: number, right: number, topPrice: number, bottomPrice: number): ResolvedDrawingAnchor[] {
  return [
    { id: 'a', type: 'point', index: left, price: topPrice },
    { id: 'b', type: 'point', index: right, price: bottomPrice },
  ]
}

const PARAMS = { timeframe: '15', upColor: '#26a69a', downColor: '#ef5350' }

/** 构造带读取结果的投影；未提供状态时表示命中路径（没有数据）。 */
function projectionOf(options: {
  state?: DrawingSeriesState
  selected?: boolean
  preview?: boolean
  renderer?: PrimaryRendererType
} = {}): DrawingProjection {
  const base = createLinearProjection()
  if (options.state === undefined) {
    return { ...base, seriesData: CHART_BARS, selected: options.selected, preview: options.preview }
  }
  return {
    ...base,
    seriesData: CHART_BARS,
    selected: options.selected,
    preview: options.preview,
    data: {
      state: options.state,
      seriesRenderer: options.renderer ?? 'candlestick',
    },
  }
}

/** 完整的一帧：1 小时图上的 15 分钟窗口，索引 1..3。 */
function drawingOf(params: Record<string, unknown> = PARAMS) {
  return createResolvedDrawing('magnifier', anchors(1, 3, 40, 5), params)
}

/** 足够宽的框：容纳 46px 的周期 chip 与状态提示。 */
function wideDrawingOf(params: Record<string, unknown> = PARAMS) {
  return createResolvedDrawing('magnifier', anchors(1, 8, 40, 5), params)
}

/** 去掉不透明背景后的柱体；背景也是一个 4 点填充区域。 */
function bodyAreas(geometry: ShapeGeometry | null) {
  return (geometry?.areas ?? []).slice(1)
}

describe('magnifier', () => {
  it('窗口按图表 K 线时间声明，并延伸到最后一根结束', () => {
    const type = new MagnifierType()
    const query = type.dataQuery(drawingOf({ timeframe: 'auto' }), {
      seriesData: CHART_BARS,
      chartBarMs: HOUR,
    })
    expect(query).toEqual({ timeframe: 'auto', from: HOUR, to: 4 * HOUR })
  })

  it('选中时在左下角输出周期 chip，未选中时不输出控件', () => {
    const type = new MagnifierType()
    const ready: DrawingSeriesState = {
      state: 'ready',
      timeframe: '15',
      bars: quarterlyBars([1, 2, 3]),
    }
    const selected = type.geometry(wideDrawingOf(), projectionOf({ state: ready, selected: true }))
    expect(selected?.controls).toEqual([
      { id: 'timeframe', rect: { x: 14, y: 174, width: 46, height: 17 } },
    ])

    const unselected = type.geometry(wideDrawingOf(), projectionOf({ state: ready }))
    expect(unselected?.controls).toBeUndefined()
  })

  it('放置预览只画虚线框，不铺背景', () => {
    const type = new MagnifierType()
    const base = createLinearProjection()
    const projection: DrawingProjection = {
      ...base,
      seriesData: CHART_BARS,
      preview: true,
      data: {
        state: { state: 'loading', timeframe: '15' },
        seriesRenderer: 'candlestick',
      },
    }
    const geometry = type.geometry(drawingOf(), projection)
    expect(geometry?.areas).toBeUndefined()
    expect(geometry?.segments).toHaveLength(4)
    expect(geometry?.segments?.every((segment) => segment.dashed === true)).toBe(true)
  })

  it('在父 K 线格内按真实时间细分，并把输出裁剪在框内', () => {
    const type = new MagnifierType()
    const ready: DrawingSeriesState = {
      state: 'ready',
      timeframe: '15',
      bars: quarterlyBars([1, 2, 3]),
    }
    const geometry = type.geometry(drawingOf(), projectionOf({ state: ready }))
    expect(geometry).not.toBeNull()
    for (const area of geometry?.areas ?? []) {
      for (const point of area.points) {
        expect(point.x).toBeGreaterThanOrEqual(10)
        expect(point.x).toBeLessThanOrEqual(30)
        expect(point.y).toBeGreaterThanOrEqual(160)
        expect(point.y).toBeLessThanOrEqual(195)
      }
    }
    for (const segment of geometry?.segments ?? []) {
      expect(segment.a.x).toBeGreaterThanOrEqual(10)
      expect(segment.a.x).toBeLessThanOrEqual(30)
      expect(segment.b.y).toBeGreaterThanOrEqual(160)
      expect(segment.b.y).toBeLessThanOrEqual(195)
    }
    // 第一根可见子 bar：父格右半段起于框左沿 10；实体宽度占 cell 的 70%。
    const firstBody = bodyAreas(geometry).find((area) => area.points.length === 4)
    expect(firstBody?.points.map((point) => point.x)).toEqual([10.375, 12.125, 12.125, 10.375])
  })

  it('子 bar 窄于 1 像素时按列合并，输出数量不超过框宽', () => {
    const type = new MagnifierType()
    const minuteBars: KLineData[] = Array.from({ length: 60 }, (_, index) => ({
      timestamp: 1 * HOUR + index * 60_000,
      open: 10,
      high: 11,
      low: 9,
      close: 10,
      volume: 100,
    }))
    const geometry = type.geometry(
      createResolvedDrawing('magnifier', anchors(1, 1.5, 40, 5), PARAMS),
      projectionOf({ state: { state: 'ready', timeframe: '1', bars: minuteBars } }),
    )
    // 框宽 5 像素，含两端最多 6 列；背景单独占一个区域。
    expect(bodyAreas(geometry).length).toBeLessThanOrEqual(6)
    expect(geometry?.areas?.length).toBeLessThanOrEqual(7)
  })

  it.each([
    { renderer: 'candlestick' as const, bodies: 8, outlines: 0 },
    { renderer: 'high-low' as const, bodies: 0, outlines: 0 },
    { renderer: 'hollow-candlestick' as const, bodies: 0, outlines: 8 },
    { renderer: 'ohlc-bar' as const, bodies: 0, outlines: 0 },
  ])('按主序列 $renderer 镜像 K 线形态', ({ renderer, bodies: bodyCount, outlines }) => {
    const type = new MagnifierType()
    const ready: DrawingSeriesState = {
      state: 'ready',
      timeframe: '15',
      bars: quarterlyBars([1, 2, 3]),
    }
    const geometry = type.geometry(drawingOf(), projectionOf({ state: ready, renderer }))
    expect(bodyAreas(geometry).filter((area) => area.points.length === 4)).toHaveLength(bodyCount)
    expect(geometry?.outlines?.length ?? 0).toBe(outlines)
  })

  it.each([
    {
      name: '没有更细周期',
      state: { state: 'unavailable', reason: 'none-lower' } as const,
      text: '当前数据源没有更细周期',
    },
    {
      name: '加载中',
      state: { state: 'loading', timeframe: '15' } as const,
      text: '加载中…',
    },
    {
      name: '无数据',
      state: { state: 'empty', timeframe: '15' } as const,
      text: '无数据',
    },
    {
      name: '读取失败',
      state: { state: 'unavailable', reason: 'fetch-failed' } as const,
      text: '更细周期数据加载失败',
    },
  ])('$name 时在框内给出提示', ({ state, text }) => {
    const type = new MagnifierType()
    const geometry = type.geometry(wideDrawingOf(), projectionOf({ state }))
    expect(geometry?.texts?.some((item) => item.value === text)).toBe(true)
    // 提示之外始终保留不透明背景与边框。
    expect(geometry?.areas?.[0]?.points).toHaveLength(4)
    expect(geometry?.segments?.slice(-4)).toHaveLength(4)
  })

  it('没有更细周期时不输出周期 chip', () => {
    const type = new MagnifierType()
    const geometry = type.geometry(
      wideDrawingOf(),
      projectionOf({ state: { state: 'unavailable', reason: 'none-lower' }, selected: true }),
    )
    expect(geometry?.controls).toBeUndefined()
  })

  it('设置暴露更细周期与涨跌色，样式默认值走主题 Token', () => {
    const type = new MagnifierType()
    const fields = type.settings().fields
    expect(fields.find((field) => field.path === 'params.timeframe')).toMatchObject({
      kind: 'select',
    })
    expect(fields.some((field) => field.tab === '文本')).toBe(false)
    expect(type.styleSpec().defaults()).toMatchObject({
      stroke: '@token:foreground',
      fill: '@token:chartBackground',
    })
  })
})
