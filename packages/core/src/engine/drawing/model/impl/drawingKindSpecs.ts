/**
 * 种类元信息：全部从 DrawingType 派生，不再维护第二份按 kind 的事实表。
 *
 * 对象树、图例、工具栏、Agent schema、锚点物化、命中与轴标签都读这里的同一份形状。
 */

import { BUILTIN_DRAWING_TYPES, requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, DrawingObject } from '../../types.js'

/** 全部种类，顺序即内置形状注册顺序。 */
export const DRAWING_KIND_VALUES: ReadonlyArray<DrawingKind> = BUILTIN_DRAWING_TYPES.map(
  (type) => type.kind,
)

/** 种类显示名。 */
export function drawingKindName(kind: DrawingKind): string {
  return requireDrawingType(kind).label
}

/** 对象树与图例使用的标签：优先图元自身的文字，其次种类名。 */
export function resolveDrawingLabel(drawing: DrawingObject): string {
  const text = drawing.text?.value.trim()
  if (text && text.length > 0) return text
  return drawingKindName(drawing.kind)
}

/** 是否填充类：需要默认填充并参与内部命中。 */
export function isFilledDrawingKind(kind: DrawingKind): boolean {
  return requireDrawingType(kind).filled
}

/** 锚点投影到哪些轴。 */
export function drawingKindAxisLabels(kind: DrawingKind): 'both' | 'price' | 'time' {
  return requireDrawingType(kind).axisLabels
}

/** 创建时写入的缺省参数。 */
export function drawingKindDefaultParams(kind: DrawingKind): Readonly<Record<string, unknown>> {
  return requireDrawingType(kind).defaultParams()
}

/** 返回种类创建时自带的缺省标签；没有时返回 undefined。 */
export function drawingKindDefaultLabels(
  kind: DrawingKind,
): import('../../types.js').DrawingLabels | undefined {
  return requireDrawingType(kind).defaultLabels()
}

/** Agent `drawing_create` 开放的种类。 */
export const AGENT_DRAWING_KINDS: ReadonlyArray<DrawingKind> = DRAWING_KIND_VALUES.filter(
  (kind) => requireDrawingType(kind).agentExposed,
)

/** 输入锚点需要的坐标轴；false 表示该轴不参与这个 kind 的锚点。 */
export interface DrawingAnchorAxes {
  readonly time: boolean
  readonly price: boolean
}

/** 返回该 kind 的输入锚点轴；由第一个槽位的存储语义决定。 */
export function drawingAnchorAxes(kind: DrawingKind): DrawingAnchorAxes {
  const slot = requireDrawingType(kind).anchorSchema().slots[0]
  if (slot?.storage === 'horizontal') return { time: false, price: true }
  if (slot?.storage === 'vertical') return { time: true, price: false }
  return { time: true, price: true }
}
