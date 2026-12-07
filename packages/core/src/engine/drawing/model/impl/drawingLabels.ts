/** 标签目标与文本的归一化规则；全部由形状声明的 spec 派生，不维护第二份名称表。 */

import type {
  DrawingLabel,
  DrawingLabelSide,
  DrawingLabels,
  DrawingLabelTarget,
  DrawingLabelTargetSpec,
} from '@363045841yyt/klinechart-plot-contracts'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind } from '../../types.js'

/** 取形状的标签目标 spec；没有覆盖时由 base 按 id 生成。 */
export function drawingLabelSpecs(
  kind: DrawingKind,
  params?: Record<string, unknown>,
): readonly DrawingLabelTargetSpec[] {
  const type = requireDrawingType(kind)
  return type.labelTargetSpecs?.(params ?? type.params.defaults()) ?? []
}

/** 按图元类型和参数列出标签目标。 */
export function drawingLabelTargets(
  kind: DrawingKind,
  params?: Record<string, unknown>,
): readonly DrawingLabelTarget[] {
  return drawingLabelSpecs(kind, params).map((spec) => spec.id)
}

/** 标签目标显示名；支持按参数解析的档位名称。 */
export function drawingLabelTargetName(
  kind: DrawingKind,
  params: Readonly<Record<string, unknown>>,
  target: DrawingLabelTarget,
): string {
  const spec = drawingLabelSpecs(kind, params as Record<string, unknown>).find(
    (candidate) => candidate.id === target,
  )
  if (!spec) return target
  return typeof spec.name === 'function' ? spec.name(params) : spec.name
}

/** 设置页和就地编辑默认选中的目标。 */
export function defaultLabelTarget(
  kind: DrawingKind,
  params?: Record<string, unknown>,
): DrawingLabelTarget | undefined {
  const specs = drawingLabelSpecs(kind, params)
  return (specs.find((spec) => spec.default) ?? specs[0])?.id
}

/** 读取单条标签并统一换行格式；上下侧是可选能力。 */
export function readDrawingLabel(value: unknown): DrawingLabel | undefined {
  if (typeof value !== 'object' || value === null || !('text' in value)) return undefined
  const record = value as Record<string, unknown>
  if (typeof record.text !== 'string' || record.position === undefined) return undefined
  const { text, position, side } = record
  if (position !== 'start' && position !== 'center' && position !== 'end') return undefined
  if (side !== undefined && side !== 'above' && side !== 'below') return undefined
  return {
    text: text.replace(/\r\n?|\n/g, '\\n'),
    position,
    ...(side === undefined ? {} : { side: side as DrawingLabelSide }),
  }
}

/** 只保留当前图元定义的命名目标。 */
export function normalizeDrawingLabels(
  kind: DrawingKind,
  labels: DrawingLabels | undefined,
  params?: Record<string, unknown>,
): DrawingLabels {
  const normalized: DrawingLabels = {}
  for (const target of drawingLabelTargets(kind, params)) {
    const label = readDrawingLabel(labels?.[target])
    if (label) normalized[target] = label
  }
  return normalized
}
