/** 形状几何到公共 primitive 的唯一适配器：填充、轮廓、线段、箭头与文字都从这里产出。 */

import type { DrawingPrimitive } from '@/foundation/plugin/index.js'
import { DEFAULT_DRAWING_FILL_OPACITY } from '@/foundation/tokens/index.js'
import type { DrawingObject, ResolvedDrawingObject } from '../types.js'
import type { DrawingType, ShapeGeometry } from './types.js'

/** 一个形状在当前帧要绘制、命中与提供标签的公共 primitive。 */
export function shapeToPrimitives(
  drawing: ResolvedDrawingObject | DrawingObject,
  geometry: ShapeGeometry,
  type: DrawingType,
): DrawingPrimitive[] {
  const style = drawing.style
  const targets = type.labelTargets(drawing.params)
  const insideTarget = targets.includes('inside') ? 'inside' : undefined
  const strokeVisible = (style.strokeWidth ?? 1) !== 0
  const primitives: DrawingPrimitive[] = []

  for (const fill of geometry.fills ?? []) {
    primitives.push({
      kind: 'area',
      labelTarget: fill.labelTarget ?? insideTarget,
      points: [...fill.points],
      closed: true,
      style: {
        ...style,
        fillOpacity:
          style.fillOpacity === undefined ? DEFAULT_DRAWING_FILL_OPACITY : style.fillOpacity,
      },
    })
  }

  for (const outline of geometry.outlines ?? []) {
    if (!strokeVisible) continue
    primitives.push({
      kind: 'polyline',
      ...(outline.closed || insideTarget === undefined ? {} : { labelTarget: insideTarget }),
      points: [...outline.points],
      closed: outline.closed,
      style,
    })
  }

  for (const segment of geometry.segments ?? []) {
    if (!strokeVisible) continue
    primitives.push({
      kind: 'line',
      ...(segment.labelTarget === undefined ? {} : { labelTarget: segment.labelTarget }),
      a: segment.a,
      b: segment.b,
      ...(segment.extend === undefined ? {} : { extend: segment.extend }),
      showEndpoints: false,
      ...(segment.text === undefined
        ? {}
        : { text: { text: segment.text, baseline: segment.textBaseline ?? 'bottom' } }),
      style: segment.dashed ? { ...style, strokeStyle: 'dashed' } : style,
    })
  }

  for (const arrow of geometry.arrows ?? []) {
    if (!strokeVisible) continue
    primitives.push({
      kind: 'arrow',
      ...(arrow.labelTarget === undefined ? {} : { labelTarget: arrow.labelTarget }),
      start: arrow.start,
      end: arrow.end,
      style,
    })
  }

  for (const text of geometry.texts ?? []) {
    primitives.push({
      kind: 'text',
      point: text.point,
      text: text.value,
      ...(text.align === undefined ? {} : { align: text.align }),
      ...(text.baseline === undefined ? {} : { baseline: text.baseline }),
      style,
    })
  }

  return primitives
}
