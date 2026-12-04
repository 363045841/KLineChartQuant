/** 创建图元时的锚点物化：数量与补齐规则全部来自形状的 AnchorSpec。 */

import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, PersistedDrawingAnchor } from '../../types.js'

/** 图元创建时用户输入的锚点数。 */
export function getDrawingInputAnchorCount(kind: DrawingKind): number {
  return requireDrawingType(kind).anchorSpec().inputs.length
}

/** 图元持久化后的完整锚点数。 */
export function getDrawingAnchorCount(kind: DrawingKind): number {
  return requireDrawingType(kind).anchorSpec().slots.length
}

/**
 * 把创建输入的锚点补齐为全部持久锚点。
 *
 * 数量不符时原样返回，交由文档层报错；形状类只负责合法输入的补齐与约束。
 */
export function materializeDrawingAnchors(
  kind: DrawingKind,
  anchors: ReadonlyArray<PersistedDrawingAnchor>,
  createAnchorId: () => string,
): PersistedDrawingAnchor[] {
  const spec = requireDrawingType(kind).anchorSpec()
  if (anchors.length !== spec.inputs.length) return [...anchors]
  return spec.materialize(anchors, createAnchorId)
}
