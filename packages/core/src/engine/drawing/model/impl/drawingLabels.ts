/** 标签目标与文本的归一化规则；全部由形状声明的 spec 派生，不维护第二份名称表。 */

import type {
  DrawingLabel,
  DrawingLabelSide,
  DrawingLabels,
  DrawingLabelsPatch,
  DrawingLabelTarget,
  DrawingLabelTargetSpec,
} from '@363045841yyt/klinechart-plot-contracts'
import { invalidDrawingParams } from '../../shape/base.js'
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

/** 标签目标错误的统一文案：没有目标的种类不再输出可被误认为键名的 none。 */
function labelTargetError(
  kind: DrawingKind,
  target: string,
  targets: readonly DrawingLabelTarget[],
) {
  if (targets.length === 0) {
    return invalidDrawingParams(kind, `Drawing kind '${kind}' has no label targets.`, 'labels')
  }
  return invalidDrawingParams(
    kind,
    `Invalid label target '${target}' for '${kind}'. Allowed targets: ${targets.join(', ')}.`,
    `labels.${target}`,
  )
}

/** 单个标签值的严格解析；空文本视为移除，非法值直接报错。 */
function requireDrawingLabel(
  kind: DrawingKind,
  target: DrawingLabelTarget,
  raw: unknown,
): DrawingLabel | null {
  const label = readDrawingLabel(raw)
  if (!label) {
    throw invalidDrawingParams(
      kind,
      `Invalid label for target '${target}'. Expected { text, position, side? }.`,
      `labels.${target}`,
    )
  }
  return label.text.length === 0 ? null : label
}

/** 创建边界的完整标签校验：整份快照必须只包含当前参数允许的目标。 */
export function parseDrawingLabels(
  kind: DrawingKind,
  params: Readonly<Record<string, unknown>>,
  raw: unknown,
): DrawingLabels {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw invalidDrawingParams(kind, 'Labels must be an object.', 'labels')
  }
  const targets = drawingLabelTargets(kind, params)
  const labels: DrawingLabels = {}
  for (const [rawTarget, value] of Object.entries(raw)) {
    const target = targets.find((candidate) => candidate === rawTarget)
    if (target === undefined) throw labelTargetError(kind, rawTarget, targets)
    const label = requireDrawingLabel(kind, target, value)
    if (label) labels[target] = label
  }
  return labels
}

/** 更新边界的标签合并：按目标校验，省略保持，null 删除，整笔非法时不产生部分修改。 */
export function applyDrawingLabelsPatch(
  kind: DrawingKind,
  params: Readonly<Record<string, unknown>>,
  current: DrawingLabels | undefined,
  patch: DrawingLabelsPatch,
): DrawingLabels {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    throw invalidDrawingParams(kind, 'Labels patch must be an object.', 'labels')
  }
  const targets = drawingLabelTargets(kind, params)
  const next: DrawingLabels = { ...current }
  for (const [rawTarget, value] of Object.entries(patch)) {
    const target = targets.find((candidate) => candidate === rawTarget)
    if (target === undefined) throw labelTargetError(kind, rawTarget, targets)
    if (value === null) {
      delete next[target]
      continue
    }
    const label = requireDrawingLabel(kind, target, value)
    if (label) next[target] = label
    else delete next[target]
  }
  return next
}
