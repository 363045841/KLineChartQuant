/**
 * 绘图几何的当前帧输入：锚点解析、投影构造与时间格式化的唯一实现。
 *
 * 渲染帧、命中路径与价格范围共用这里的规则，新增投影能力只改一处。
 */

import { createFrameCoordinates } from '@/engine/coordinates/impl/frameCoordinates.js'
import type { RenderContext } from '@/foundation/plugin/index.js'
import type { FrameCoordinates } from '@/foundation/geometry/frameCoordinates.js'
import type { TimeFormatter } from '@/foundation/time/index.js'
import { createScriptColorResolver, resolveThemeColors } from '@/foundation/tokens/index.js'
import type { ChartSeriesDatum, KLineData } from '@/foundation/types/price.js'
import type { DrawingDataProjection } from '../../data/types.js'
import type {
  DrawingObject,
  PersistedDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types.js'
import type { DrawingProjection } from '../../shape/types.js'
import type { DrawingFrame, DrawingFrameAxis, DrawingTextMeasure } from '../types.js'
import { resolveDrawingRenderAxis } from './drawingAxis.js'
import { formatDrawingTime } from './drawingTimeText.js'
import { resolveDrawingColors } from './resolveDrawingColors.js'
import { measureDrawingText } from './textMeasure.js'

/** 帧级 K 线快照：整帧只构造一次，价格范围与全部绘图投影共享同一份数组。 */
export type DrawingSeriesSnapshot = readonly KLineData[]

/** 从当前帧原始序列构造 K 线快照；只有这里执行全量过滤，分时点与 close 非数字的条目按精确判定排除。 */
export function createDrawingSeriesSnapshot(
  data: ReadonlyArray<ChartSeriesDatum>,
): DrawingSeriesSnapshot {
  return data.filter(
    (item): item is KLineData => 'close' in item && typeof item.close === 'number',
  )
}

/** 构造一张绘图帧快照所需的只读输入；所有来源字段都在这里一次声明。 */
export interface DrawingFrameInput {
  readonly plotWidth: number
  readonly paneHeight: number
  readonly scrollLeft: number
  readonly priceDecimals?: number
  readonly range: { readonly start: number; readonly end: number }
  readonly period: string
  readonly seriesData: readonly KLineData[]
  readonly displayTimeFormatter: TimeFormatter
  readonly measureText: DrawingTextMeasure
  readonly colorResolver: ReturnType<typeof createScriptColorResolver>
  readonly axisFor: (drawing: Pick<DrawingObject, 'id' | 'ownerId'>) => DrawingFrameAxis
}

/** 解析持久锚点时间：数字时间戳、数字字符串与日期字符串都归一到毫秒。 */
function parseAnchorTime(time: PersistedDrawingAnchor['time']): number | undefined {
  if (typeof time === 'number') return Number.isFinite(time) ? time : undefined
  if (typeof time !== 'string' || time.length === 0) return undefined
  const numeric = Number(time)
  const parsed = Number.isFinite(numeric) ? numeric : Date.parse(time)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** 已解析锚点的数字时间戳；缺失时为 null。 */
export function resolvedAnchorTime(anchor: ResolvedDrawingAnchor): number | null {
  const time = typeof anchor.time === 'string' ? Number(anchor.time) : anchor.time
  return time !== undefined && Number.isFinite(time) ? time : null
}

/** 将单个持久化锚点解析成当前帧索引与数字时间戳。 */
function resolveAnchorForFrame(
  anchor: PersistedDrawingAnchor,
  drawing: DrawingObject,
  coordinates: FrameCoordinates,
): ResolvedDrawingAnchor {
  if (anchor.type === 'horizontal') return { ...anchor, index: 0 }
  const timestamp = parseAnchorTime(anchor.time)
  if (anchor.logicalIndex !== undefined) {
    const { time: _storedTime, ...stored } = anchor
    const time = coordinates.logicalToTime(anchor.logicalIndex)
    return {
      ...stored,
      ...(time === null ? {} : { time }),
      index: anchor.logicalIndex,
    }
  }
  const withTime = timestamp === undefined ? anchor : { ...anchor, time: timestamp }
  if (timestamp === undefined) return { ...withTime, index: Number.NaN }
  const index =
    (drawing.xloc === 'bar_time'
      ? coordinates.timeToLogical(timestamp)
      : coordinates.timeToSlot(timestamp)) ?? Number.NaN
  return { ...withTime, index }
}

/**
 * 构造绘图帧快照：锚点解析与投影构造只依赖这份快照。
 *
 * @param input 帧内只读字段与轴解析器
 * @returns 可供渲染、命中与价格范围共用的帧快照
 */
export function createDrawingFrame(input: DrawingFrameInput): DrawingFrame {
  const formatTime = (timestamp: number): string =>
    formatDrawingTime(input.displayTimeFormatter, input.period, timestamp)
  return {
    plotWidth: input.plotWidth,
    paneHeight: input.paneHeight,
    scrollLeft: input.scrollLeft,
    priceDecimals: input.priceDecimals,
    range: input.range,
    period: input.period,
    seriesData: input.seriesData,
    measureText: input.measureText,
    axisFor: input.axisFor,
    formatTime,
    resolveDrawing(drawing) {
      const coordinates = input.axisFor(drawing).coordinates
      const anchors = drawing.anchors.map((anchor) =>
        resolveAnchorForFrame(anchor, drawing, coordinates),
      )
      const colors = resolveDrawingColors(
        drawing.kind,
        drawing.style,
        drawing.params,
        input.colorResolver,
      )
      return { ...drawing, anchors, style: colors.style, params: colors.params }
    },
  }
}

/** 渲染帧上下文级缓存：同一帧的命中与投影复用同一份快照，不跨帧持有。 */
const renderFrameCache = new WeakMap<RenderContext, DrawingFrame>()

/** 从渲染帧上下文与帧级 K 线快照构造绘图帧；配合同一帧的 RenderContext 使用。 */
export function renderContextDrawingFrame(
  context: RenderContext,
  seriesData: DrawingSeriesSnapshot,
): DrawingFrame {
  const cached = renderFrameCache.get(context)
  if (cached) return cached
  const colorResolver = createScriptColorResolver(
    resolveThemeColors(context.theme, context.isAsiaMarket, context.colorPresetSettings),
  )
  const primaryAxisId = context.pane.primaryAxisId
  const axisCache = new Map<string, DrawingFrameAxis>()
  const frame = createDrawingFrame({
    plotWidth: context.viewport.plotWidth,
    paneHeight: context.pane.height,
    scrollLeft: context.viewport.scrollLeft,
    priceDecimals: context.priceDecimals,
    range: context.range,
    period: context.period,
    seriesData,
    displayTimeFormatter: context.displayTimeFormatter,
    measureText: measureDrawingText,
    colorResolver,
    axisFor: (drawing) => {
      const axisId = resolveDrawingRenderAxis(context.pane, drawing)
      const cachedAxis = axisCache.get(axisId)
      if (cachedAxis) return cachedAxis
      const paneAxis = context.pane.axis(axisId)
      const coordinates =
        axisId === primaryAxisId
          ? context.coordinates
          : createFrameCoordinates({
              data: context.data,
              range: context.range,
              kLineCenters: context.kLineCenters,
              scrollLeft: context.scrollLeft,
              dpr: context.dpr,
              kWidth: context.kWidth,
              kGap: context.kGap,
              dataView: context.dataView,
              priceAxis: paneAxis,
            })
      const axis: DrawingFrameAxis = {
        axisId,
        coordinates,
        isLogAxis: paneAxis.isLogScale(),
      }
      axisCache.set(axisId, axis)
      return axis
    },
  })
  renderFrameCache.set(context, frame)
  return frame
}

/** 构造单轴投影的唯一入口；文字度量、时间格式与坐标换算都来自帧快照。 */
export function createDrawingProjection(
  frame: DrawingFrame,
  axis: DrawingFrameAxis,
  options: {
    readonly selected?: boolean
    readonly preview?: boolean
    readonly data?: DrawingDataProjection
  } = {},
): DrawingProjection {
  return {
    seriesData: frame.seriesData,
    plotWidth: frame.plotWidth,
    paneHeight: frame.paneHeight,
    measureText: frame.measureText,
    scrollLeft: frame.scrollLeft,
    isLogAxis: axis.isLogAxis,
    priceDecimals: frame.priceDecimals,
    xOf: (index) => axis.coordinates.logicalToX(index) ?? Number.NaN,
    yOf: (price) => axis.coordinates.priceToY(price) ?? Number.NaN,
    formatTime: frame.formatTime,
    ...(options.data === undefined ? {} : { data: options.data }),
    selected: options.selected === true,
    preview: options.preview === true,
  }
}

/** 已解析图元的锚点是否能投影成几何；水平锚点只看价格，其余都要有效索引。 */
export function hasResolvableAnchors(drawing: ResolvedDrawingObject): boolean {
  return drawing.anchors.every((anchor) => {
    if (anchor.type !== 'vertical' && !Number.isFinite(anchor.price)) return false
    return Number.isFinite(anchor.index)
  })
}
