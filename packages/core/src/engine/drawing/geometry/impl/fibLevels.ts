/**
 * 斐波那契档位：默认档位、屏幕水平线与标签目标在绘制和命中检测间共享。
 */

import type { Point } from '@/foundation/geometry/index.js'
import type { DrawingLabelTarget } from '../../types.js'

/** 默认回撤档位；图元参数可通过 levels 覆盖。 */
export const DEFAULT_FIB_LEVELS: readonly number[] = Object.freeze([
  0, 0.236, 0.382, 0.5, 0.618, 0.786, 1,
])

/** 一个档位在屏幕上的水平线。 */
export interface FibLevelLine {
  readonly ratio: number
  readonly left: number
  readonly right: number
  readonly y: number
}

/** 用回撤比例标识标签，层级顺序变化时仍指向原水平线。 */
export function fibLabelTarget(ratio: number): DrawingLabelTarget {
  return `level:${ratio}`
}

/**
 * 按两个锚点计算每个档位的水平线。
 * @param levels 档位比例
 * @param a 第一个锚点的屏幕坐标
 * @param b 第二个锚点的屏幕坐标
 * @returns 每个档位的比例与左右端点
 */
export function fibLevelLines(
  levels: readonly number[],
  a: Point,
  b: Point,
): FibLevelLine[] {
  const left = Math.min(a.x, b.x)
  const right = Math.max(a.x, b.x)
  return levels.map((ratio) => ({
    ratio,
    left,
    right,
    y: a.y + (b.y - a.y) * ratio,
  }))
}
