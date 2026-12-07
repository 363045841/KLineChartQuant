/**
 * 第 8 版图元迁移：把透明度、箭头、延伸、文字内容合并成唯一表示。
 *
 * 只在存储/导入边界按文档版本执行；运行时不存在新旧两种形状。
 */

import type { DrawingObject } from '../../types.js'
import {
  DEFAULT_DRAWING_STROKE,
  multiplyAlpha,
  withAlpha,
} from '@/foundation/tokens/index.js'

/** V7 area renderers applied this opacity when the document omitted it. */
const LEGACY_FILLED_KINDS = new Set<string>([
  'rectangle', 'triangle', 'ellipse', 'circle', 'rotatedrect',
  'parallel-channel', 'flat-line', 'disjoint-channel', 'regression-channel',
])

/** 填充透明度并入颜色 alpha；不再保留第二份透明度字段。 */
function migrateFill(drawing: DrawingObject): DrawingObject {
  const style = { ...drawing.style } as DrawingObject['style'] & Record<string, unknown>
  const opacity = typeof style.fillOpacity === 'number' ? style.fillOpacity
    : LEGACY_FILLED_KINDS.has(drawing.kind) ? 0.1 : undefined
  if (typeof opacity === 'number') {
    const base = style.fill === 'inherit' || style.fill === undefined ? style.stroke : style.fill
    style.fill = multiplyAlpha(String(base ?? DEFAULT_DRAWING_STROKE), opacity)
  }
  delete style.fillOpacity
  return { ...drawing, style }
}

/** 脚本 LineStyle 的箭头值搬进正交的 arrow 字段。 */
function migrateArrow(drawing: DrawingObject): DrawingObject {
  const style = drawing.style
  const legacy = (style as Record<string, unknown>).strokeStyle
  if (legacy !== 'arrow_left' && legacy !== 'arrow_right' && legacy !== 'arrow_both') {
    return drawing
  }
  const arrow = legacy === 'arrow_left' ? 'start' : legacy === 'arrow_right' ? 'end' : 'both'
  return { ...drawing, style: { ...style, strokeStyle: 'solid', arrow } }
}

/** 平行通道的延伸从 params 搬到图元顶层。 */
function migrateExtend(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'parallel-channel') return drawing
  const params = { ...drawing.params }
  const value = params.extend
  if (value === undefined) return drawing
  delete params.extend
  return { ...drawing, params, extend: value as DrawingObject['extend'] }
}

/** 文本工具的 labels.inside 内容搬进 DrawingText。 */
function migrateText(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'label') return drawing
  const label = drawing.labels?.inside
  if (!label) return drawing
  const labels = { ...drawing.labels }
  delete labels.inside
  return {
    ...drawing,
    ...(drawing.text === undefined
      ? {
          text: {
            value: label.text,
          align: label.position === 'end' ? 'right' as const : label.position === 'center' ? 'center' as const : 'left' as const,
            verticalAlign: 'middle' as const,
          },
        }
      : {}),
    labels,
  }
}

/** 多空计划的主开关改名。 */
function migratePosition(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'position') return drawing
  const params = { ...drawing.params }
  if (params.showLabels === undefined) return drawing
  const showText = params.showText ?? params.showLabels
  delete params.showLabels
  return { ...drawing, params: { ...params, showText } }
}

/** 圆弧/曲线原本没有填充；用透明填充保持迁移前后外观一致。 */
function preserveOpenOutlineFill(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'arc' && drawing.kind !== 'curve') return drawing
  return {
    ...drawing,
    style: { ...drawing.style, fill: withAlpha(String(drawing.style.stroke ?? DEFAULT_DRAWING_STROKE), 0) },
  }
}

/** 迁移单个图元；未知 kind 原样保留。 */
function migrateDrawingV8(drawing: DrawingObject): DrawingObject {
  return [migrateFill, migrateArrow, migrateExtend, migrateText, migratePosition, preserveOpenOutlineFill].reduce(
    (current, step) => step(current),
    drawing,
  )
}

/** 迁移一份文档里的图元。 */
export function migrateDrawingsV8<T extends { readonly drawings?: ReadonlyArray<DrawingObject> }>(
  document: T,
): T {
  const drawings = document.drawings
  if (!Array.isArray(drawings) || drawings.length === 0) return document
  return { ...document, drawings: drawings.map(migrateDrawingV8) }
}
