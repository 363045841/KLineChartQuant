/** 锚点存储语义校验：文档写入与设置补丁共用同一份规则。 */

import type { AnchorStorage } from '../../shape/types.js'
import type { PersistedDrawingAnchor } from '../../types.js'

/** 按槽位存储语义校验坐标；点锚点同时要求时间与价格。 */
export function isAnchorStorageValid(
  anchor: PersistedDrawingAnchor,
  storage: AnchorStorage,
): boolean {
  if (storage === 'horizontal') {
    return anchor.type === 'horizontal' && Number.isFinite(anchor.price)
  }
  if (storage === 'vertical') {
    return anchor.type === 'vertical' && Number.isFinite(Number(anchor.time))
  }
  return (
    anchor.type !== 'horizontal' &&
    anchor.type !== 'vertical' &&
    Number.isFinite(anchor.price) &&
    Number.isFinite(Number(anchor.time))
  )
}
