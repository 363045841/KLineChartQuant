/**
 * 斐波那契档位的标签身份。
 *
 * 档位以数组索引为稳定身份：比例可以编辑，标签仍指向同一条水平线。
 */

import type { DrawingLabelTarget } from '../../types.js'

/** 用档位索引标识标签；比例变化或重排不会改变身份。 */
export function fibLabelTarget(index: number): DrawingLabelTarget {
  return `level:${index}`
}
