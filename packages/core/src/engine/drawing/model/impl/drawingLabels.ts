/** 维护图元标签的命名目标和文本归一化规则；目标表由形状类提供。 */
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, DrawingLabel, DrawingLabels, DrawingLabelTarget } from '../../types.js'

/** 按图元类型和参数列出标签目标。 */
export function drawingLabelTargets(
  kind: DrawingKind,
  params: Record<string, unknown> = {},
): readonly DrawingLabelTarget[] {
  return requireDrawingType(kind).labelTargets(params)
}

/** 设置页和就地编辑默认选中的目标。 */
export function defaultLabelTarget(
  kind: DrawingKind,
  params: Record<string, unknown> = {},
): DrawingLabelTarget | undefined {
  const targets = drawingLabelTargets(kind, params)
  if ((kind === 'rectangle' || kind === 'label') && targets.includes('inside')) return 'inside'
  return targets[0]
}

/** 验证单条标签并统一换行格式。 */
export function readDrawingLabel(value: unknown): DrawingLabel | undefined {
  if (typeof value !== 'object' || value === null || !('text' in value)) return undefined
  if (typeof value.text !== 'string' || !('position' in value)) return undefined
  const { text, position } = value
  if (position !== 'start' && position !== 'center' && position !== 'end') return undefined
  return { text: text.replace(/\r\n?|\n/g, '\\n'), position }
}

/** 只保留当前图元定义的命名目标。 */
export function normalizeDrawingLabels(
  kind: DrawingKind,
  labels: DrawingLabels | undefined,
  params?: Record<string, unknown>,
): DrawingLabels {
  const normalized: DrawingLabels = {}
  for (const target of drawingLabelTargets(kind, params ?? {})) {
    const label = readDrawingLabel(labels?.[target])
    if (label) normalized[target] = label
  }
  return normalized
}
