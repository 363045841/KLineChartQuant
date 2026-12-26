/**
 * 图元文档归一化：参数解析/迁移、样式补齐、延伸值与标签清洗只在边界发生一次。
 *
 * 渲染与几何消费的是归一化后的对象，不再写默认值兜底。
 */

import { normalizeColorValue } from '@/foundation/tokens/index.js'
import { mapDrawingParamColors, mapDrawingStyleColors } from '../../shape/colorFields.js'
import { findDrawingType, requireDrawingType } from '../../shape/registry.js'
import { resolveDrawingStyle } from '../../shape/style.js'
import type { DrawingType } from '../../shape/types.js'
import type { DrawingObject } from '../../types.js'
import { normalizeDrawingLabels } from './drawingLabels.js'
import { materializeDrawingAnchors } from './materializeAnchors.js'

/** 应用已解析参数与完整样式，归一化颜色后再筛掉不再存在的标签目标。 */
function rewriteDrawing(drawing: DrawingObject, type: DrawingType): DrawingObject {
  const parsed = type.params.parse(drawing.params)
  const params = mapDrawingParamColors(type, parsed, normalizeColorValue)
  const style = mapDrawingStyleColors(
    resolveDrawingStyle(type.styleSpec(), drawing.style),
    normalizeColorValue,
  )
  const labels = normalizeDrawingLabels(drawing.kind, drawing.labels, params)
  const defaultText = type.defaultText?.()
  const defaultExtend = type.defaultExtend
  return {
    ...drawing,
    ...(drawing.text === undefined && defaultText ? { text: defaultText } : {}),
    style,
    params,
    ...(drawing.extend === undefined && defaultExtend !== undefined && defaultExtend !== 'none'
      ? { extend: defaultExtend }
      : {}),
    ...(drawing.labels !== undefined || Object.keys(labels).length > 0 ? { labels } : {}),
  }
}

/** 当前数据的归一化：使用持久化解析补齐已知字段并忽略未知字段；命令输入已在进入前严格校验。 */
export function normalizeCurrentDrawing(drawing: DrawingObject): DrawingObject {
  return rewriteDrawing(drawing, requireDrawingType(drawing.kind))
}

/**
 * 导入/归档边界的归一化：只验证当前形状。
 *
 * 历史文档必须先在布局加载管线按版本迁移，不能在每次 import 时猜测版本；
 * 否则非幂等的迁移（例如圆弧/曲线的旧外观保留）会反复覆盖用户设置。
 */
export function normalizeImportedDrawing(drawing: DrawingObject): DrawingObject {
  const type = findDrawingType(drawing.kind)
  if (!type) return drawing
  const ids = new Set(drawing.anchors.map((anchor) => anchor.id))
  let index = 0
  const anchors = materializeDrawingAnchors(drawing.kind, drawing.anchors, () => {
    let id: string
    do id = `${drawing.id}:anchor:${index++}`
    while (ids.has(id))
    return id
  })
  return rewriteDrawing({ ...drawing, anchors }, type)
}
