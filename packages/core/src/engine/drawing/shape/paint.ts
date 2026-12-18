/** 形状几何到公共 primitive 的唯一适配器：区域、轮廓、线段、箭头与文字都从这里产出。 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingPrimitive } from '@/foundation/plugin/index.js'
import { DRAWING_STYLE_FIELDS } from './style.js'
import type { ResolvedDrawingObject } from '../types.js'
import type { DrawingType, ShapeGeometry } from './types.js'

/** 合并逐元素样式；未声明的字段继续继承图元样式。 */
/** 单一适配器负责补齐默认填充色；几何层不重复声明透明度。 */
function withAreaStyle(style: DrawingStyle): DrawingStyle {
  return style.fill === undefined
    ? { ...style, fill: String(DRAWING_STYLE_FIELDS.fill.defaultValue) }
    : style
}

function withElementStyle(
  base: DrawingStyle,
  override: Partial<DrawingStyle> | undefined,
): DrawingStyle {
  return override === undefined ? base : { ...base, ...override }
}

/** 一个形状在当前帧要绘制、命中与提供标签的公共 primitive。 */
export function shapeToPrimitives(
  drawing: ResolvedDrawingObject,
  geometry: ShapeGeometry,
  type: DrawingType,
): DrawingPrimitive[] {
  const style = drawing.style
  const insideTarget = type.labelTargetSpecs?.(drawing.params).some((spec) => spec.id === 'inside') ? 'inside' : undefined
  const strokeVisible = style.strokeWidth !== 0
  const primitives: DrawingPrimitive[] = []

  for (const area of geometry.areas ?? []) {
    primitives.push({
      kind: 'area',
      labelTarget: area.labelTarget ?? insideTarget,
      points: [...area.points],
      closed: true,
      style: withElementStyle(withAreaStyle(style), area.style),
    })
  }

  for (const outline of geometry.outlines ?? []) {
    if (!strokeVisible) continue
    primitives.push({
      kind: 'polyline',
      ...(outline.closed || insideTarget === undefined ? {} : { labelTarget: insideTarget }),
      points: [...outline.points],
      closed: outline.closed,
      style: withElementStyle(style, outline.style),
    })
  }

  for (const segment of geometry.segments ?? []) {
    if (!strokeVisible) continue
    const segmentStyle = segment.dashed
      ? withElementStyle({ ...style, strokeStyle: 'dashed' }, segment.style)
      : withElementStyle(style, segment.style)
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
      style: segmentStyle,
    })
  }

  for (const text of geometry.texts ?? []) {
    primitives.push({
      kind: 'text',
      point: text.point,
      text: text.value,
      ...(text.align === undefined ? {} : { align: text.align }),
      ...(text.baseline === undefined ? {} : { baseline: text.baseline }),
      ...(text.selectionOnly === undefined ? {} : { selectionOnly: text.selectionOnly }),
      style: withElementStyle(style, text.style),
    })
  }

  return primitives
}
