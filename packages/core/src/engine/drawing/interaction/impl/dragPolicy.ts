/** 拖拽策略：跟随规则与线中点手柄由形状类提供，这里只做查询适配。 */

import type { LineHandle } from '../../geometry/types.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind } from '../../types.js'
import type { MovingAnchor } from '../types.js'

/** 解析拖动某个锚点时一起移动的锚点；未声明跟随的形状只动自身。 */
export function resolveAnchorFollowers(kind: DrawingKind, index: number): readonly MovingAnchor[] {
  return requireDrawingType(kind).dragFollowers?.(index) ?? [{ index }]
}

/** 解析线中点手柄；下标即形状 lineHandles 的下标。 */
export function resolveLineHandle(kind: DrawingKind, lineIndex: number): LineHandle | null {
  const line = requireDrawingType(kind).lineHandles?.()[lineIndex]
  if (!line || line.handle === null) return null
  return { index: lineIndex, from: line.from, to: line.to, axis: line.handle }
}
