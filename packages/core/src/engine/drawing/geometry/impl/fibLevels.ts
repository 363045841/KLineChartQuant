/**
 * 斐波那契档位的标签身份。
 *
 * 档位以 ratio 为稳定身份，标签在设置面板里仍然指向同一条水平线。
 */

import type { DrawingLabelTarget } from '../../types.js'

/** 用回撤比例标识标签，层级顺序变化时仍指向原水平线。 */
export function fibLabelTarget(ratio: number): DrawingLabelTarget {
  return `level:${ratio}`
}
