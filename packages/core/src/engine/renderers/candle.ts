/** K 线蜡烛图 Layer：投影实体、边框与影线，通过公共原语写入 Scene 指定目标。 */
import type { WorldRectBatch } from '@/engine/renderers/barGeometry/types.js'
import { HOLLOW_BODY_KLINE_SHAPES } from '../../foundation/config/chartSettings.js'
import type { BoundRenderContext, RenderContext } from '../../foundation/plugin/index.js'
import { type ColorTokens, resolveThemeColors } from '../../foundation/tokens/index.js'
import { ChartDataViewId } from '../../foundation/types/chartView.js'
import { getKLineTrend } from '../../foundation/types/kLine.js'
import type { KLineData } from '../../foundation/types/price.js'
import { ScaleType } from '../../foundation/types/scaleType.js'
import { createRetainedGeometry } from '../../rendering/scene/retainedGeometry.js'
import type { DrawListLayer } from '../../rendering/scene/types.js'
import {
  createProjectionRevision,
  sameProjectionRevision,
} from '../frame/impl/retainedProjection.js'
import type { ProjectionRevision } from '../frame/types.js'
import { paintBarBatches } from './barGeometry/impl/paintBars.js'
import { paintCloseSeries } from './closeSeries/impl/paintCloseSeries.js'
import { computeHeikinAshiBars, computeLineBreakBars, computeRenkoBars } from './derivedBars.js'
import { projectOhlc } from './ohlcGeometry/impl/projectOhlc.js'
import type { OhlcGeometryInput, OhlcRect } from './ohlcGeometry/types.js'

type CandleSide = 'up' | 'down'
type CandlePart = 'body' | 'border' | 'wick'

/** 每个涨跌方向都必须按实体、边框、影线分开提交，颜色关系只决定几何是否合并。 */
const CANDLE_SIDES: readonly CandleSide[] = ['up', 'down']
const CANDLE_PARTS: readonly CandlePart[] = ['body', 'border', 'wick']

type CandleColorKey =
  | 'candleUpBody'
  | 'candleUpBorder'
  | 'candleUpWick'
  | 'candleDownBody'
  | 'candleDownBorder'
  | 'candleDownWick'

const CANDLE_COLOR_KEYS: Record<CandleSide, Record<CandlePart, CandleColorKey>> = {
  up: { body: 'candleUpBody', border: 'candleUpBorder', wick: 'candleUpWick' },
  down: { body: 'candleDownBody', border: 'candleDownBorder', wick: 'candleDownWick' },
}

/** 缓冲池属于 Layer，避免其他图表覆盖已保留的几何。 */
type CandleBuffers = Record<CandleSide, Record<CandlePart, Float64Array | null>>

type CandleBatch = {
  buf: Float64Array
  count: number
}

type PreparedCandles = Record<CandleSide, Record<CandlePart, CandleBatch>>

function ensureBufferCapacity(pool: Float64Array | null, requiredFloats: number): Float64Array {
  if (pool && pool.length >= requiredFloats) return pool
  const newLen = Math.max(requiredFloats, Math.ceil((pool?.length ?? 0) * 1.5))
  return new Float64Array(newLen)
}

/** 把一根 K 线的几何追加到目标批次，并维护矩形数量。 */
function appendRects(batch: CandleBatch, rects: readonly OhlcRect[]): void {
  for (const rect of rects) {
    batch.buf.set(rect, batch.count * 4)
    batch.count++
  }
}

/** 按方向与部件组合出当前帧要提交的全部矩形批次。 */
function collectBatches(prepared: PreparedCandles, colors: ColorTokens): WorldRectBatch[] {
  const batches: WorldRectBatch[] = []
  for (const side of CANDLE_SIDES) {
    for (const part of CANDLE_PARTS) {
      const { buf, count } = prepared[side][part]
      batches.push({ buf, count, color: colors[CANDLE_COLOR_KEYS[side][part]] })
    }
  }
  return batches
}

/**
 * 创建 K 线画笔；归属、身份和显示形态分派由行情对象统一负责。
 */
export function createCandlePainter(): Pick<
  DrawListLayer<BoundRenderContext>,
  'paint' | 'dispose'
> {
  const buffers: CandleBuffers = {
    up: { body: null, border: null, wick: null },
    down: { body: null, border: null, wick: null },
  }
  const retained = createRetainedGeometry<PreparedCandles, ProjectionRevision>(
    sameProjectionRevision,
  )
  return {
    paint(context: BoundRenderContext) {
      if (context.dataView !== ChartDataViewId.KLine) return
      const { axis, data, range, kWidthPx, dpr, kLineCenters, settings } = context
      const klineShape = settings?.klineShape
      if (klineShape === 'line' || klineShape === 'area') {
        paintCloseSeries(context, klineShape)
        return
      }
      const hollow = klineShape !== undefined && HOLLOW_BODY_KLINE_SHAPES.has(klineShape)
      const shape: OhlcGeometryInput['shape'] =
        klineShape === 'ohlc-bar' || klineShape === 'high-low'
          ? klineShape
          : hollow
            ? 'hollow-candlestick'
            : 'candlestick'
      const colors = resolveThemeColors(
        context.theme,
        context.isAsiaMarket,
        context.colorPresetSettings,
      )
      const rawData = data as KLineData[]
      if (!rawData.length) return

      // 实体、边框与影线只有在颜色相同时才允许合并几何；颜色不同时必须分开提交各自批次。
      const separateBorder =
        colors.candleUpBorder !== colors.candleUpBody ||
        colors.candleDownBorder !== colors.candleDownBody
      const mergeWick =
        colors.candleUpWick === colors.candleUpBody &&
        colors.candleDownWick === colors.candleDownBody

      const build = () => {
        const effectiveData =
          klineShape === 'heikin-ashi'
            ? computeHeikinAshiBars(rawData)
            : klineShape === 'renko'
              ? computeRenkoBars(rawData)
              : klineShape === 'line-break'
                ? computeLineBreakBars(rawData)
                : rawData
        return prepareCandles({
          axis,
          data: effectiveData,
          range,
          kWidthPx,
          dpr,
          kLineCenters,
          zoomLevel: context.zoomLevel ?? 1,
          buffers,
          shape,
          separateBorder,
          mergeWick,
        })
      }
      // 无版本的直接调用不能继续持有旧版本，缓冲将在下面重新写入。
      if (context.dataRevision === undefined) retained.clear()
      const prepared =
        context.dataRevision === undefined
          ? build()
          : retained.read(
              createProjectionRevision(context, [
                context.dataRevision,
                context.dataView,
                context.zoomLevel ?? 1,
                klineShape ?? shape,
                separateBorder,
                mergeWick,
              ]),
              build,
            )

      paintBarBatches(context, collectBatches(prepared, colors))
    },
    dispose() {
      retained.clear()
      for (const side of CANDLE_SIDES) {
        for (const part of CANDLE_PARTS) buffers[side][part] = null
      }
    },
  }
}

/** 准备逐方向逐部件的缓冲；只有保留几何失效或颜色合并条件变化时才重新填充。 */
function createPreparedCandles(args: {
  buffers: CandleBuffers
  maxRects: number
  shape: OhlcGeometryInput['shape']
  separateBorder: boolean
}): PreparedCandles {
  const rectsPerBar: Record<CandlePart, number> = {
    body: args.shape === 'ohlc-bar' ? 3 : 1,
    border: args.shape === 'hollow-candlestick' || args.separateBorder ? 4 : 0,
    wick: 2,
  }
  const createBatch = (side: CandleSide, part: CandlePart): CandleBatch => {
    const requiredFloats = args.maxRects * rectsPerBar[part] * 4
    const buf = ensureBufferCapacity(args.buffers[side][part], requiredFloats)
    args.buffers[side][part] = buf
    return { buf, count: 0 }
  }
  return {
    up: {
      body: createBatch('up', 'body'),
      border: createBatch('up', 'border'),
      wick: createBatch('up', 'wick'),
    },
    down: {
      body: createBatch('down', 'body'),
      border: createBatch('down', 'border'),
      wick: createBatch('down', 'wick'),
    },
  }
}

/** 投影当前可见 K 线，并按涨跌方向把实体、边框、影线写入各自批次。 */
function prepareCandles(args: {
  axis: RenderContext['pane']['axes'][number]['yAxis']
  data: KLineData[]
  range: { start: number; end: number }
  kWidthPx: number
  dpr: number
  kLineCenters: number[]
  zoomLevel: number
  buffers: CandleBuffers
  shape: OhlcGeometryInput['shape']
  separateBorder: boolean
  mergeWick: boolean
}): PreparedCandles {
  const { axis, data, range, kWidthPx, dpr, kLineCenters, shape, separateBorder, mergeWick } = args

  const prepared = createPreparedCandles({
    buffers: args.buffers,
    maxRects: Math.max(1, range.end - range.start),
    shape,
    separateBorder,
  })

  // 预取 displayRange，避免循环内每根 K 线 4 次 getDisplayRange()
  const { maxPrice, minPrice } = axis.getDisplayRange()
  const contentTop = axis.getContentTop()
  const viewHeight = axis.getContentHeight()
  const isLinear = axis.getScaleType() === ScaleType.Linear
  let fastPriceToY: (price: number) => number
  if (isLinear) {
    const priceRange = maxPrice - minPrice || 1
    const scaleK = viewHeight / priceRange
    const scaleB = contentTop + viewHeight
    fastPriceToY = (price: number) => scaleB - (price - minPrice) * scaleK
  } else {
    fastPriceToY = (price: number) => axis.priceToY(price)
  }

  for (let i = range.start; i < range.end && i < data.length; i++) {
    const e = data[i]
    if (!e) continue

    const centerLogical = kLineCenters[i - range.start]
    if (centerLogical === undefined) continue

    const geometry = projectOhlc({
      openY: fastPriceToY(e.open),
      highY: fastPriceToY(e.high),
      lowY: fastPriceToY(e.low),
      closeY: fastPriceToY(e.close),
      center: centerLogical,
      widthPx: kWidthPx,
      dpr,
      zoomLevel: args.zoomLevel,
      shape,
      separateBorder,
      mergeWick,
    })

    const preClose = i > 0 ? data[i - 1]?.close : undefined
    const side = getKLineTrend(e, preClose) === 'up' ? 'up' : 'down'
    const batches = prepared[side]
    appendRects(batches.body, geometry.body)
    appendRects(batches.border, geometry.border)
    appendRects(batches.wick, geometry.wick)
  }

  return prepared
}
