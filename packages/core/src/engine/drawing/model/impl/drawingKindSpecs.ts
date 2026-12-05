/**
 * 种类元信息：全部从 DrawingType 派生，不再维护第二份按 kind 的事实表。
 *
 * 对象树、图例、工具栏、Agent schema、锚点物化、命中与轴标签都读这里的同一份形状。
 */

import type { DrawingStyle } from '@/foundation/plugin/index.js'
import { BUILTIN_DRAWING_TYPES, requireDrawingType } from '../../shape/registry.js'
import type { AnchorStorage, DrawingStyleKey, ParamField } from '../../shape/types.js'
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

/** 是否支持填充：由样式声明决定，不再单独维护 filled 布尔。 */
export function drawingSupportsFill(kind: DrawingKind): boolean {
  return requireDrawingType(kind).styleSpec().editable().includes('fill')
}

/** 锚点投影到哪些轴。 */
export function drawingKindAxisLabels(kind: DrawingKind): 'both' | 'price' | 'time' {
  return requireDrawingType(kind).axisLabels
}

/** 创建时使用的缺省样式。 */
export function drawingKindDefaultStyle(kind: DrawingKind): DrawingStyle {
  return requireDrawingType(kind).styleSpec().defaults()
}

/** 设置面板可编辑的样式字段。 */
export function drawingKindStyleFields(kind: DrawingKind): readonly DrawingStyleKey[] {
  return requireDrawingType(kind).styleSpec().editable()
}

/** 设置面板可编辑的参数声明。 */
export function drawingKindParamFields(kind: DrawingKind): readonly ParamField[] {
  return requireDrawingType(kind).params.fields()
}

/** 导入边界：把历史参数迁移为当前形状；普通读写必须走形状的 params.parse。 */
export function migrateDrawingParams(
  kind: DrawingKind,
  params: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return requireDrawingType(kind).params.migrate(params)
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

/** 每个输入锚点需要的坐标轴；不再假设整组锚点共用同一组轴。 */
export interface DrawingInputAnchorAxes {
  readonly time: boolean
  readonly price: boolean
}

/** 锚点存储语义 → 需要的输入轴。 */
function inputAxes(storage: AnchorStorage): DrawingInputAnchorAxes {
  if (storage === 'horizontal') return { time: false, price: true }
  if (storage === 'vertical') return { time: true, price: false }
  return { time: true, price: true }
}

/** 返回该 kind 每个输入槽位需要的坐标轴。 */
export function drawingInputAxes(kind: DrawingKind): readonly DrawingInputAnchorAxes[] {
  return requireDrawingType(kind)
    .anchorSpec()
    .inputs.map((slot) => inputAxes(slot.storage))
}

/** 返回该 kind 每个持久化槽位需要的坐标轴；快照读取使用。 */
export function drawingSlotAxes(kind: DrawingKind): readonly DrawingInputAnchorAxes[] {
  return requireDrawingType(kind)
    .anchorSpec()
    .slots.map((slot) => inputAxes(slot.storage))
}
