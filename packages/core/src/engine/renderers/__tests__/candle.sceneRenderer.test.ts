import { describe, expect, it, vi } from 'vitest'
import {
  createMockCanvasContext,
  createMockRenderContext,
  type MockPaneInfoOverrides,
  type MockRenderContextOverrides,
} from '@/engine/__tests__/helpers/renderTestKit'
import { MAIN_PANE_ID } from '@/engine/pane/types'
import type { RenderContext } from '@/foundation/plugin/index'
import { createMockRenderer } from '@/rendering/render/__tests__/helpers/rendererTestKit'
import type { Renderer, RendererName } from '@/rendering/render/Renderer'
import { createPriceSeriesLayer as createCandleLayer } from '../priceSeries'

/** 以主图身份调用 K 线 Layer.paint；sceneRenderer 由上下文携带。 */
function paint(context: RenderContext): void {
  createCandleLayer(MAIN_PANE_ID).paint({ ...context, paneId: 'main', clear: false })
}

/** 构造蜡烛图 renderer 关心的 pane 差异项。 */
function makePane(): MockPaneInfoOverrides {
  return {
    id: 'main',
    top: 0,
    height: 400,
    yAxis: {
      getDisplayRange: () => ({ maxPrice: 110, minPrice: 90 }),
      getContentTop: () => 10,
      getContentBottom: () => 390,
      getContentHeight: () => 380,
      getScaleType: () => 'linear',
      priceToY: (p) => 200 - (p - 100),
    },
  }
}

/** 构造蜡烛图 renderer 所需的最小上下文，只覆盖用例声明的差异。 */
function createCtx(
  sceneRenderer: Renderer | undefined,
  overrides: MockRenderContextOverrides = {},
): RenderContext {
  return createMockRenderContext({
    kWidth: 8,
    kGap: 2,
    dpr: 1,
    paneWidth: 800,
    theme: 'dark',
    viewport: { scrollLeft: 0, plotWidth: 800, plotHeight: 400 },
    sceneRenderer,
    zoomLevel: 1,
    ...overrides,
    pane: { ...makePane(), ...overrides.pane, axisIds: ['axis:main:price'] },
  })
}

/** 构造等值蜡烛序列。 */
function makeBars(length: number) {
  return Array.from({ length }, (_, i) => ({
    timestamp: i,
    open: 100,
    high: 105,
    low: 95,
    close: 102,
    volume: 1000,
  }))
}

/** 观察公共矩形原语；坐标单位与 Canvas 完全一致。 */
function makeSceneRenderer(capsName: RendererName = 'webgl2') {
  const r = createMockRenderer({ capsName })
  return {
    r,
    submit: r.primitives.paint,
    rectangles: () =>
      r.primitives.paint.mock.calls.flatMap(([, commands]) =>
        commands.flatMap((command) => {
          if (command.kind === 'rect')
            return [[command.x, command.y, command.width, command.height]]
          if (command.kind !== 'rects') return []
          const rects: Array<[number, number, number, number]> = []
          for (let offset = 0; offset < command.data.length; offset += 4)
            rects.push([
              command.data[offset]!,
              command.data[offset + 1]!,
              command.data[offset + 2]!,
              command.data[offset + 3]!,
            ])
          return rects
        }),
      ),
  }
}

describe('candle sceneRenderer path', () => {
  it.each(['webgl2', 'webgpu', 'canvas2d'] as const)(
    'draws full-width high-low bodies on %s and invalidates retained OHLC geometry',
    (capsName) => {
      const renderer = makeSceneRenderer(capsName)
      const layer = createCandleLayer(MAIN_PANE_ID)
      const context = createCtx(renderer.r, {
        data: makeBars(2),
        range: { start: 0, end: 2 },
        kLineCenters: [10, 20],
        kWidthPx: 11,
        dataRevision: 1,
      })
      layer.paint({
        ...context,
        paneId: 'main',
        clear: false,
        settings: { klineShape: 'ohlc-bar' },
      })
      expect(renderer.rectangles()).toHaveLength(6)
      renderer.submit.mockClear()
      layer.paint({
        ...context,
        paneId: 'main',
        clear: false,
        settings: { klineShape: 'high-low' },
      })
      const rectangles = renderer.rectangles()
      expect(rectangles).toHaveLength(2)
      for (const rect of rectangles) {
        expect(rect[1]).toBe(105)
        expect(rect[2]).toBe(11)
        expect(rect[3]).toBe(190)
      }
      layer.dispose()
    },
  )

  it.each(['line', 'area'] as const)(
    'draws close prices for %s without candle geometry',
    (klineShape) => {
      const renderer = makeSceneRenderer()
      const data = makeBars(3)
      paint(
        createCtx(renderer.r, {
          data,
          range: { start: 0, end: 3 },
          kLineCenters: [10, 20, 30],
          settings: { klineShape },
        }),
      )
      const commands = renderer.submit.mock.calls.flatMap(([, primitives]) => primitives)
      const stroke = commands.find((command) => command.kind === 'stroke')
      expect(stroke?.kind).toBe('stroke')
      if (stroke?.kind !== 'stroke') return
      expect(stroke.paths).toEqual([
        [
          { x: 10, y: 198 },
          { x: 20, y: 198 },
          { x: 30, y: 198 },
        ],
      ])
      expect(renderer.rectangles()).toEqual([])
      const fills = commands.filter((command) => command.kind === 'fill')
      expect(fills).toHaveLength(klineShape === 'area' ? 1 : 0)
      if (klineShape === 'area') {
        expect(fills[0]?.paths[0]?.slice(3)).toEqual([
          { x: 30, y: 390 },
          { x: 20, y: 390 },
          { x: 10, y: 390 },
        ])
      }
    },
  )

  it.each([
    { capsName: 'webgl2', backend: 'webgl', klineShape: 'candlestick' },
    { capsName: 'webgl2', backend: 'webgl', klineShape: 'footprint' },
    { capsName: 'webgpu', backend: 'webgpu', klineShape: 'candlestick' },
  ] as const)(
    'draws $klineShape through the scene primitive target on $backend',
    ({ capsName, backend, klineShape }) => {
      const { r, submit } = makeSceneRenderer(capsName)

      const ctx = createCtx(r, {
        data: makeBars(5),
        range: { start: 0, end: 5 },
        kLinePositions: [0, 10, 20, 30, 40],
        kLineCenters: [4, 14, 24, 34, 44],
        settings: { rendererBackend: backend, klineShape },
      })

      paint(ctx)

      expect(submit).toHaveBeenCalledOnce()
      expect(submit.mock.calls[0]?.[0]).toBe(ctx.ctx)
    },
  )

  it('falls to Canvas2D on the same target when primitive execution fails', () => {
    const { r, submit } = makeSceneRenderer()
    submit.mockReturnValue(false)
    const ctx2d = createMockCanvasContext()

    const ctx = createCtx(r, {
      ctx: ctx2d,
      data: makeBars(3),
      range: { start: 0, end: 3 },
      kLinePositions: [0, 10, 20],
      kLineCenters: [4, 14, 24],
      settings: { rendererBackend: 'webgl' },
    })

    paint(ctx)

    expect(ctx2d.fillRect).toHaveBeenCalled()
  })
})

describe('candle preparation', () => {
  it('足迹模式在没有历史成交时仍绘制全部可见空心 K 线和影线', () => {
    const canvas = createMockCanvasContext()
    const context = createCtx(undefined, {
      ctx: canvas,
      data: makeBars(5),
      range: { start: 0, end: 5 },
      kLineCenters: [4, 14, 24, 34, 44],
      kWidthPx: 8,
      settings: { klineShape: 'footprint' },
    })
    paint(context)
    const footprintRects = [...vi.mocked(canvas.fillRect).mock.calls]
    expect(footprintRects).toHaveLength(30)
    vi.mocked(canvas.fillRect).mockClear()
    paint({ ...context, settings: { klineShape: 'hollow-candlestick' } })
    expect(vi.mocked(canvas.fillRect).mock.calls).toEqual(footprintRects)
  })

  it('同一行情版本切换美国线使缓存失效，GPU 与 Canvas 使用相同矩形', () => {
    const canvas = createMockCanvasContext()
    const layer = createCandleLayer(MAIN_PANE_ID)
    const context = createCtx(undefined, {
      ctx: canvas,
      data: makeBars(1),
      range: { start: 0, end: 1 },
      kLineCenters: [100],
      kWidthPx: 11,
      dataRevision: 1,
      settings: { klineShape: 'candlestick' },
    })
    layer.paint(context)
    vi.mocked(canvas.fillRect).mockClear()
    const barContext = { ...context, settings: { klineShape: 'ohlc-bar' } } as const
    layer.paint(barContext)
    const rects = vi.mocked(canvas.fillRect).mock.calls
    expect(rects).toHaveLength(3)
    const [stem, open, close] = rects
    if (!stem || !open || !close) throw new Error('Missing OHLC geometry')
    expect(open[0] + open[2]).toBe(stem[0])
    expect(close[0]).toBe(stem[0] + stem[2])
    for (const backend of ['webgl2', 'webgpu'] as const) {
      const { r, rectangles } = makeSceneRenderer(backend)
      layer.paint({ ...barContext, sceneRenderer: r })
      expect(rectangles()).toEqual(rects)
    }
    layer.dispose()
  })

  it.each([1, 1.25, 1.5, 2, 3].flatMap((dpr) => [false, true].map((down) => ({ dpr, down }))))(
    'hollow candles preserve transparent interiors and backend geometry at DPR=$dpr down=$down',
    ({ dpr, down }) => {
      const canvas = createMockCanvasContext()
      const layer = createCandleLayer(MAIN_PANE_ID)
      const bar = { ...makeBars(1)[0]!, open: down ? 102 : 100, close: down ? 100 : 102 }
      const context = createCtx(undefined, {
        ctx: canvas,
        data: [bar],
        range: { start: 0, end: 1 },
        kLineCenters: [100],
        kWidthPx: 11,
        dpr,
        dataRevision: 1,
        settings: { klineShape: 'hollow-candlestick' },
      })
      layer.paint(context)
      const rectangles = vi.mocked(canvas.fillRect).mock.calls
      expect(rectangles).toHaveLength(6)
      const top = rectangles[0]!
      const bottom = rectangles[1]!
      const middleX = top[0] + top[2] / 2
      const middleY = (top[1] + bottom[1]) / 2
      expect(
        rectangles.some(
          ([x, y, width, height]) =>
            middleX > x && middleX < x + width && middleY > y && middleY < y + height,
        ),
      ).toBe(false)
      for (const rectangle of rectangles)
        for (const value of rectangle) expect(value * dpr).toBeCloseTo(Math.round(value * dpr), 4)
      for (const backend of ['webgl2', 'webgpu'] as const) {
        const { r, rectangles: submittedRectangles } = makeSceneRenderer(backend)
        layer.paint({ ...context, sceneRenderer: r })
        expect(submittedRectangles()).toEqual(rectangles)
      }
      // 同一数据版本切换形态必须重建几何。
      vi.mocked(canvas.fillRect).mockClear()
      layer.paint({ ...context, settings: { ...context.settings, klineShape: 'candlestick' } })
      expect(canvas.fillRect).toHaveBeenCalledTimes(3)
      layer.dispose()
    },
  )

  it.each([1, 1.25, 1.5, 2, 3])('doji body stays one physical pixel high at DPR=%s', (dpr) => {
    const canvas = createMockCanvasContext()
    paint(
      createCtx(undefined, {
        ctx: canvas,
        data: [{ timestamp: 1, open: 100, close: 100, high: 105, low: 95 }],
        range: { start: 0, end: 1 },
        kLineCenters: [100],
        kWidthPx: 5,
        dpr,
      }),
    )
    const rectangles = vi.mocked(canvas.fillRect).mock.calls
    expect(rectangles[0]![3] * dpr).toBeCloseTo(1, 5)
    for (const rectangle of rectangles) {
      for (const value of rectangle) {
        expect(value * dpr).toBeCloseTo(Math.round(value * dpr), 4)
      }
    }
  })

  it.each([1, 1.25, 1.5, 2, 3].flatMap((dpr) => [30, 31].map((bodyPx) => ({ dpr, bodyPx }))))(
    'both wick tiers stay centered across backends at DPR=$dpr and body width=$bodyPx',
    ({ dpr, bodyPx }) => {
      const canvas = createMockCanvasContext()
      const layer = createCandleLayer(MAIN_PANE_ID)
      const { r, submit, rectangles: submittedRectangles } = makeSceneRenderer()
      const context = createCtx(undefined, {
        ctx: canvas,
        dataRevision: 1,
        data: makeBars(1),
        range: { start: 0, end: 1 },
        kLineCenters: [100],
        dpr,
      })
      // 实体宽度和数据版本不变，验证级别切换独立使影线缓存失效。
      for (const { zoomLevel, wickPx } of [
        { zoomLevel: 1, wickPx: 1 },
        { zoomLevel: 9, wickPx: 1 },
        { zoomLevel: 10, wickPx: 2 },
        { zoomLevel: 20, wickPx: 2 },
        { zoomLevel: 9, wickPx: 1 },
      ]) {
        vi.mocked(canvas.fillRect).mockClear()
        submit.mockClear()
        const projected = { ...context, kWidthPx: bodyPx, kWidth: bodyPx / dpr, zoomLevel }
        layer.paint(projected)
        const rectangles = vi.mocked(canvas.fillRect).mock.calls
        expect(rectangles).toHaveLength(3)
        const body = rectangles[0]!
        expect(body[0] * dpr).toBeCloseTo(Math.round(body[0] * dpr), 5)
        expect((body[2] * dpr) % 2).toBeCloseTo(wickPx % 2, 5)
        for (const wick of rectangles.slice(1)) {
          expect(wick[2] * dpr).toBeCloseTo(wickPx, 5)
          expect(wick[0] * dpr).toBeCloseTo(Math.round(wick[0] * dpr), 5)
          expect(wick[0] + wick[2] / 2).toBeCloseTo(body[0] + body[2] / 2, 5)
          const leftMargin = wick[0] - body[0]
          const rightMargin = body[0] + body[2] - wick[0] - wick[2]
          expect(leftMargin).toBeCloseTo(rightMargin, 5)
          expect(leftMargin * dpr).toBeCloseTo(Math.round(leftMargin * dpr), 5)
        }
        layer.paint({ ...projected, sceneRenderer: r })
        expect(submit).toHaveBeenCalledOnce()
        const submitted = submittedRectangles()
        expect(submitted).toEqual(rectangles)
        for (const wick of submitted.slice(1)) {
          expect(wick[2]! * dpr).toBeCloseTo(wickPx, 5)
          expect(wick[0]! * dpr).toBeCloseTo(Math.round(wick[0]! * dpr), 5)
          expect(wick[0]! + wick[2]! / 2).toBeCloseTo(body[0] + body[2] / 2, 5)
        }
      }
      layer.dispose()
    },
  )

  it('retains unchanged geometry, replays after another chart, and invalidates on data updates', () => {
    const closeRead = vi.fn(() => 102)
    const canvas = createMockCanvasContext()
    const context = createCtx(undefined, {
      ctx: canvas,
      dataRevision: 1,
      data: [
        {
          timestamp: 1,
          open: 100,
          high: 105,
          low: 95,
          get close() {
            return closeRead()
          },
        },
      ],
      range: { start: 0, end: 1 },
      kLineCenters: [10],
    })
    const layer = createCandleLayer(MAIN_PANE_ID)
    layer.paint(context)
    const firstRects = [...vi.mocked(canvas.fillRect).mock.calls]
    const reads = closeRead.mock.calls.length

    // 另一个图表生成不同几何不能覆盖本 Layer 保留的缓冲。
    paint(
      createCtx(undefined, {
        data: makeBars(1),
        range: { start: 0, end: 1 },
        kLineCenters: [200],
      }),
    )
    vi.mocked(canvas.fillRect).mockClear()
    layer.paint({ ...context, data: [...context.data], kLineCenters: [10] })
    expect(closeRead).toHaveBeenCalledTimes(reads)
    expect(vi.mocked(canvas.fillRect).mock.calls).toEqual(firstRects)

    closeRead.mockReturnValue(104)
    vi.mocked(canvas.fillRect).mockClear()
    layer.paint({ ...context, dataRevision: 2 })
    expect(closeRead.mock.calls.length).toBeGreaterThan(reads)
    expect(vi.mocked(canvas.fillRect).mock.calls).not.toEqual(firstRects)
    layer.dispose()
  })

  /** 读取当前场景提交的矩形批次颜色与矩形数。 */
  function rectBatches(renderer: ReturnType<typeof makeSceneRenderer>) {
    return renderer.r.primitives.paint.mock.calls.flatMap(([, primitives]) =>
      primitives.flatMap((primitive) =>
        primitive.kind === 'rects'
          ? [{ color: primitive.color, count: primitive.data.length / 4 }]
          : [],
      ),
    )
  }

  const colors = {
    candleUpBody: '#111111',
    candleUpBorder: '#222222',
    candleUpWick: '#333333',
    candleDownBody: '#444444',
    candleDownBorder: '#555555',
    candleDownWick: '#666666',
  }
  const bars = [
    { ...makeBars(1)[0]!, open: 100, close: 104, high: 106, low: 96 },
    { ...makeBars(1)[0]!, open: 104, close: 100, high: 105, low: 95 },
  ]
  const createCandleContext = (
    renderer: ReturnType<typeof makeSceneRenderer>,
    palette: typeof colors,
    kWidthPx = 8,
  ) =>
    createCtx(renderer.r, {
      data: bars,
      range: { start: 0, end: 2 },
      kLineCenters: [10, 30],
      kWidthPx,
      dataRevision: 1,
      colorPresetSettings: { dark: palette },
    })

  it.each([
    {
      name: '实体、边框、影线分别按各自 Token 提交',
      palette: colors,
      kWidthPx: 8,
      expected: [
        { color: colors.candleUpBody, count: 1 },
        { color: colors.candleUpBorder, count: 4 },
        { color: colors.candleUpWick, count: 2 },
        { color: colors.candleDownBody, count: 1 },
        { color: colors.candleDownBorder, count: 4 },
        { color: colors.candleDownWick, count: 2 },
      ],
    },
    {
      name: '边框与实体同色时不额外提交边框批次',
      palette: {
        ...colors,
        candleUpBorder: colors.candleUpBody,
        candleDownBorder: colors.candleDownBody,
      },
      kWidthPx: 8,
      expected: [
        { color: colors.candleUpBody, count: 1 },
        { color: colors.candleUpWick, count: 2 },
        { color: colors.candleDownBody, count: 1 },
        { color: colors.candleDownWick, count: 2 },
      ],
    },
    {
      name: '三色相同且窄实体时合并为单矩形批次',
      palette: {
        ...colors,
        candleUpBorder: colors.candleUpBody,
        candleUpWick: colors.candleUpBody,
        candleDownBorder: colors.candleDownBody,
        candleDownWick: colors.candleDownBody,
      },
      kWidthPx: 1,
      expected: [
        { color: colors.candleUpBody, count: 1 },
        { color: colors.candleDownBody, count: 1 },
      ],
    },
  ])('$name', ({ palette, kWidthPx, expected }) => {
    const renderer = makeSceneRenderer()
    const layer = createCandleLayer(MAIN_PANE_ID)
    layer.paint(createCandleContext(renderer, palette, kWidthPx))
    expect(rectBatches(renderer)).toEqual(expected)
    layer.dispose()
  })

  it('切换边框颜色后重建保留几何，不复用旧拆批结果', () => {
    const renderer = makeSceneRenderer()
    const layer = createCandleLayer(MAIN_PANE_ID)
    layer.paint(createCandleContext(renderer, colors))
    renderer.r.primitives.paint.mockClear()

    const merged = {
      ...colors,
      candleUpBorder: colors.candleUpBody,
      candleDownBorder: colors.candleDownBody,
    }
    layer.paint(createCandleContext(renderer, merged))
    expect(rectBatches(renderer)).toEqual([
      { color: colors.candleUpBody, count: 1 },
      { color: colors.candleUpWick, count: 2 },
      { color: colors.candleDownBody, count: 1 },
      { color: colors.candleDownWick, count: 2 },
    ])
    layer.dispose()
  })

  it.each([
    { dpr: 2 },
    { kWidthPx: 9 },
    { kLineCenters: [30] },
    { pane: { height: 600 } },
    { pane: { yAxis: { getDisplayRange: () => ({ minPrice: 80, maxPrice: 120 }) } } },
  ])('invalidates retained geometry when projection changes: %j', (changes) => {
    const context = createCtx(undefined, {
      dataRevision: 1,
      data: makeBars(1),
      range: { start: 0, end: 1 },
      kLineCenters: [10],
    })
    const retainedLayer = createCandleLayer(MAIN_PANE_ID)
    retainedLayer.paint(context)
    const changed = createCtx(undefined, {
      dataRevision: 1,
      data: makeBars(1),
      range: { start: 0, end: 1 },
      kLineCenters: [10],
      ...changes,
    })
    retainedLayer.paint(changed)
    const actual = [...vi.mocked(changed.ctx.fillRect).mock.calls]
    vi.mocked(changed.ctx.fillRect).mockClear()
    paint(changed)
    expect(vi.mocked(changed.ctx.fillRect).mock.calls).toEqual(actual)
    retainedLayer.dispose()
  })
})
