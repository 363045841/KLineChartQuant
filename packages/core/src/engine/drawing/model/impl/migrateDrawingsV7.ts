/**
 * 第 7 版图元迁移：补齐完整样式，并把 Fib 档位标签从比例身份改为索引身份。
 *
 * 只在存储/导入边界按文档版本调用一次；运行时只认迁移后的形状。
 */

import { findDrawingType } from '../../shape/registry.js'
import { resolveDrawingStyle } from '../../shape/style.js'
import type { DrawingKind, DrawingLabels, DrawingLabelTarget, DrawingObject } from '../../types.js'
import { migrateDrawingParams } from './drawingKindSpecs.js'

/** 带图元数组的文档形状；布局文档与布局归档里的具名文档都满足。 */
export interface DrawingsDocument {
  readonly drawings?: ReadonlyArray<DrawingObject>
}

/** 判断记录是否带合法图元数组；迁移只消费这一部分。 */
export function isDrawingsDocument(
  value: Record<string, unknown>,
): value is Record<string, unknown> & DrawingsDocument {
  return value.drawings === undefined || Array.isArray(value.drawings)
}

/** 使用档位标签的 Fib 种类。 */
const FIB_KINDS: ReadonlySet<DrawingKind> = new Set<DrawingKind>([
  'fib-retracement',
  'fib-extension',
  'fib-extension-trend',
])

/** 从参数里取档位数组；形状不符时返回 null。 */
function readLevels(params: Readonly<Record<string, unknown>>): ReadonlyArray<unknown> | null {
  const levels = params.levels
  return Array.isArray(levels) ? levels : null
}

/** 建立旧比例 → 新索引的映射；只认带有限比例的对象。 */
function ratioIndex(levels: ReadonlyArray<unknown>): ReadonlyMap<number, number> {
  const index = new Map<number, number>()
  for (const [position, entry] of levels.entries()) {
    if (typeof entry !== 'object' || entry === null || !('ratio' in entry)) continue
    const ratio = (entry as { readonly ratio: unknown }).ratio
    if (typeof ratio === 'number' && Number.isFinite(ratio)) index.set(ratio, position)
  }
  return index
}

/**
 * 把旧的 `level:<ratio>` 标签改写成 `level:<index>`。
 *
 * @param labels 旧标签表
 * @param levels 迁移后的档位数组
 * @returns 新标签表；不存在的比例对应标签会被移除
 */
function remapLevelLabels(
  labels: DrawingLabels | undefined,
  levels: ReadonlyArray<unknown>,
): DrawingLabels | undefined {
  if (!labels) return labels
  const index = ratioIndex(levels)
  const next: DrawingLabels = {}
  for (const [target, value] of Object.entries(labels)) {
    if (!target.startsWith('level:')) {
      next[target as DrawingLabelTarget] = value
      continue
    }
    const ratio = Number(target.slice('level:'.length))
    const position = index.get(ratio)
    if (position === undefined) continue
    next[`level:${position}`] = value
  }
  return next
}

/** 旧 Fib 参数没有显示开关；新形状一定有 `showRatios`。 */
function isLegacyFibParams(params: Readonly<Record<string, unknown>>): boolean {
  return params.showRatios === undefined
}

/** 迁移单个 Fib 图元的参数与标签；不是旧形状时原样返回。 */
function migrateFibDrawing(drawing: DrawingObject): DrawingObject {
  if (!FIB_KINDS.has(drawing.kind) || !isLegacyFibParams(drawing.params)) return drawing
  const params = migrateDrawingParams(drawing.kind, drawing.params)
  const levels = readLevels(params)
  const labels = levels ? remapLevelLabels(drawing.labels, levels) : drawing.labels
  return {
    ...drawing,
    params,
    ...(labels === undefined ? {} : { labels }),
  }
}

/**
 * 迁移单个图元：补齐样式默认值，再处理 Fib 旧参数与标签。
 *
 * 未知 kind 原样保留，供跨版本导入。
 *
 * @param drawing 导入的图元
 * @returns 当前形状的图元
 */
function migrateDrawingV7(drawing: DrawingObject): DrawingObject {
  const type = findDrawingType(drawing.kind)
  if (!type) return drawing
  const style = resolveDrawingStyle(type.styleSpec(), drawing.style)
  // V8 still needs the stored fill to compute the legacy opacity.
  if (drawing.style.fill === undefined) delete style.fill
  else style.fill = drawing.style.fill
  return migrateFibDrawing({
    ...drawing,
    style,
  })
}

/**
 * 迁移一份文档里的图元；未知种类原样保留。
 *
 * @param document 布局文档或归档里的具名文档
 * @returns 迁移后的文档；没有图元时返回原对象
 */
export function migrateDrawingsV7<T extends DrawingsDocument>(document: T): T {
  const drawings = document.drawings
  if (!Array.isArray(drawings) || drawings.length === 0) return document
  return { ...document, drawings: drawings.map(migrateDrawingV7) }
}
