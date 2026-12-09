/** 对象坐标绑定契约：对象只声明绑到哪条轴；当前轴只存在于绑定上下文。 */
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { BoundRenderAxis, RenderGeometryContext } from '../plugin/types.js'
import { ScaleType } from '../types/scaleType.js'

export interface AxisBinding {
  readonly objectId: string
  readonly paneId: string
  readonly axisId: string
}

/** 显式绑定当前绘制坐标；不存在的轴由 Pane API 抛出异常。 */
export function bindRenderAxis<T extends RenderGeometryContext>(
  context: T,
  axisId: string,
): T & BoundRenderAxis {
  if (axisId.length === 0)
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴身份不能为空')
  const axis = context.pane.axis(axisId)
  // 调用方显式提供的帧变换优先；根上下文没有变换时才从绑定轴派生。
  const dataTransform =
    context.dataTransform ??
    (axis.getScaleType() === ScaleType.Linear
      ? {
          offsetX: context.scrollLeft,
          yOffset: axis.priceToY(0),
          yScale: axis.priceToY(1) - axis.priceToY(0),
        }
      : undefined)
  return {
    ...context,
    axisId,
    axis,
    ...(dataTransform === undefined ? {} : { dataTransform }),
  }
}
