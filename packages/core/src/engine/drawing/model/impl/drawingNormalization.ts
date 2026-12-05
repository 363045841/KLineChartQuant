/**
 * 图元文档归一化：把参数解析/迁移与标签清洗集中在一个边界完成。
 *
 * - 当前数据（创建、更新）严格解析参数，历史形状直接报错；
 * - 导入/归档数据允许形状 codec 把历史参数迁移到当前形状；
 * - 未知 kind 原样保留，供跨版本布局导入。
 */

import { findDrawingType, requireDrawingType } from '../../shape/registry.js'
import { syncSharedAnchors } from '../../shape/sharedAnchors.js'
import type { DrawingObject } from '../../types.js'
import { normalizeDrawingLabels } from './drawingLabels.js'

/** 应用已解析参数，并按当前参数筛掉不再存在的标签目标。 */
function rewriteDrawing(
  drawing: DrawingObject,
  params: Record<string, unknown>,
  keepEmptyLabels: boolean,
): DrawingObject {
  const labels = normalizeDrawingLabels(drawing.kind, drawing.labels, params)
  return {
    ...drawing,
    params,
    ...(keepEmptyLabels || drawing.labels !== undefined || Object.keys(labels).length > 0
      ? { labels }
      : {}),
  }
}

/**
 * 当前数据的归一化：严格解析参数，历史形状直接报错。
 *
 * @param drawing 创建或更新提交的图元
 * @returns 参数与标签均为当前形状的图元
 */
export function normalizeCurrentDrawing(drawing: DrawingObject): DrawingObject {
  return rewriteDrawing(
    drawing,
    requireDrawingType(drawing.kind).params.parse(drawing.params),
    true,
  )
}

/**
 * 导入/归档边界的归一化：允许把历史参数迁移到当前形状。
 *
 * 未知 kind 原样保留：布局可能来自更新版本，不能让旧客户端因为一个未知工具清空整份布局。
 *
 * @param drawing 文档或导入的图元
 * @returns 当前参数形状的图元
 */
export function normalizeImportedDrawing(drawing: DrawingObject): DrawingObject {
  const type = findDrawingType(drawing.kind)
  if (!type) return drawing
  return rewriteDrawing(
    { ...drawing, anchors: syncSharedAnchors(type.anchorSpec(), drawing.anchors) },
    type.params.migrate(drawing.params),
    false,
  )
}
