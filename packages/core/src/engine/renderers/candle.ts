/** K 线蜡烛图 Layer：投影实体与影线，通过公共原语写入 Scene 指定目标。 */
import { HOLLOW_BODY_KLINE_SHAPES } from '../../foundation/config/chartSettings.js'
import type { BoundRenderContext, RenderContext } from '../../foundation/plugin/index.js'
import { resolveThemeColors } from '../../foundation/tokens/index.js'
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
import type { OhlcGeometryInput } from './ohlcGeometry/types.js'

/** 缓冲池属于 Layer，避免其他图表覆盖已保留的几何。 */
type CandleBuffers = {
  upBody: Float64Array | null
  downBody: Float64Array | null
  upBorder: Float64Array | null
  downBorder: Float64Array | null
  upWick: Float64Array | null
  downWick: Float64Array | null
}

function ensureBufferCapacity(pool: Float64Array | null, requiredFloats: number): Float64Array {
  if (pool && pool.length >= requiredFloats) return pool
  const newLen = Math.max(requiredFloats, Math.ceil((pool?.length ?? 0) * 1.5))
  return new Float64Array(newLen)
}

type PreparedCandles = {
  upBodyBuf: Float64Array
  upBodyCount: number
  downBodyBuf: Float64Array
  downBodyCount: number
  upBorderBuf: Float64Array
  upBorderCount: number
  downBorderBuf: Float64Array
  downBorderCount: number
  upWickBuf: Float64Array
  upWickCount: number
  downWickBuf: Float64Array
  downWickCount: number
}

/**
 * 创建 K 线画笔；归属、身份和显示形态分派由行情对象统一负责。
 */
export function createCandlePainter(): Pick<
  DrawListLayer<BoundRenderContext>,
  'paint' | 'dispose'
> {
  const buffers: CandleBuffers = {
    upBody: null,
    downBody: null,
    upBorder: null,
    downBorder: null,
    upWick: null,
    downWick: null,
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

      paintBarBatches(context, [
        { buf: prepared.upBodyBuf, count: prepared.upBodyCount, color: colors.candleUpBody },
        { buf: prepared.downBodyBuf, count: prepared.downBodyCount, color: colors.candleDownBody },
        { buf: prepared.upBorderBuf, count: prepared.upBorderCount, color: colors.candleUpBorder },
        {
          buf: prepared.downBorderBuf,
          count: prepared.downBorderCount,
          color: colors.candleDownBorder,
        },
        { buf: prepared.upWickBuf, count: prepared.upWickCount, color: colors.candleUpWick },
        { buf: prepared.downWickBuf, count: prepared.downWickCount, color: colors.candleDownWick },
      ])
    },
    dispose() {
      retained.clear()
      buffers.upBody = buffers.downBody = buffers.upBorder = buffers.downBorder = null
      buffers.upWick = buffers.downWick = null
    },
  }
}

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
  const { axis, data, range, kWidthPx, dpr, kLineCenters, buffers, separateBorder, mergeWick } =
    args

  const maxRects = Math.max(1, range.end - range.start)
  const bodyRectsPerBar = args.shape === 'ohlc-bar' ? 3 : 1
  const borderRectsPerBar = args.shape === 'hollow-candlestick' || separateBorder ? 4 : 0
  const upBodyBuf = ensureBufferCapacity(buffers.upBody, maxRects * bodyRectsPerBar * 4)
  buffers.upBody = upBodyBuf
  const downBodyBuf = ensureBufferCapacity(buffers.downBody, maxRects * bodyRectsPerBar * 4)
  buffers.downBody = downBodyBuf
  const upBorderBuf = ensureBufferCapacity(buffers.upBorder, maxRects * borderRectsPerBar * 4)
  buffers.upBorder = upBorderBuf
  const downBorderBuf = ensureBufferCapacity(buffers.downBorder, maxRects * borderRectsPerBar * 4)
  buffers.downBorder = downBorderBuf
  const upWickBuf = ensureBufferCapacity(buffers.upWick, maxRects * 2 * 4)
  buffers.upWick = upWickBuf
  const downWickBuf = ensureBufferCapacity(buffers.downWick, maxRects * 2 * 4)
  buffers.downWick = downWickBuf
  let upBodyCount = 0
  let downBodyCount = 0
  let upBorderCount = 0
  let downBorderCount = 0
  let upWickCount = 0
  let downWickCount = 0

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
      shape: args.shape,
      separateBorder,
      mergeWick,
    })

    const preClose = i > 0 ? data[i - 1]?.close : undefined
    const trend = getKLineTrend(e, preClose)
    const isUp = trend === 'up'

    const bodyBuf = isUp ? upBodyBuf : downBodyBuf
    for (const rect of geometry.body) {
      const bodyOff = (isUp ? upBodyCount++ : downBodyCount++) * 4
      bodyBuf.set(rect, bodyOff)
    }

    const borderBuf = isUp ? upBorderBuf : downBorderBuf
    for (const rect of geometry.border) {
      const borderOff = (isUp ? upBorderCount++ : downBorderCount++) * 4
      borderBuf.set(rect, borderOff)
    }

    for (const rect of geometry.wick) {
      const wickBuf = isUp ? upWickBuf : downWickBuf
      const wickOff = (isUp ? upWickCount++ : downWickCount++) * 4
      wickBuf.set(rect, wickOff)
    }
  }

  return {
    upBodyBuf,
    upBodyCount,
    downBodyBuf,
    downBodyCount,
    upBorderBuf,
    upBorderCount,
    downBorderBuf,
    downBorderCount,
    upWickBuf,
    upWickCount,
    downWickBuf,
    downWickCount,
  }
}
