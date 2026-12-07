/** 创建图元时的锚点物化：数量、补齐规则与共享时间都来自形状的 AnchorSpec。 */

import { findDrawingType, requireDrawingType } from '../../shape/registry.js'
import { syncSharedAnchors } from '../../shape/sharedAnchors.js'
import type { DrawingKind, PersistedDrawingAnchor } from '../../types.js'

/** 图元创建时用户输入的锚点数；未知 kind 抛错，不静默返回 0。 */
export function getDrawingInputAnchorCount(kind: DrawingKind): number {
  return requireDrawingType(kind).anchorSpec().inputs.length
}

/**
 * 把创建输入的锚点补齐为全部持久锚点。
 *
 * 数量不符时原样返回，交由文档层报错；未知 kind 原样保留，供跨版本布局导入。
 */
export function materializeDrawingAnchors(
  kind: DrawingKind,
  anchors: ReadonlyArray<PersistedDrawingAnchor>,
  createAnchorId: () => string,
): PersistedDrawingAnchor[] {
  const type = findDrawingType(kind)
  if (!type) return [...anchors]
  const spec = type.anchorSpec()
  if (anchors.length !== spec.inputs.length) return syncSharedAnchors(spec, anchors)
  return syncSharedAnchors(spec, spec.materialize(anchors, createAnchorId))
}
