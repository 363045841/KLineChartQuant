/**
 * 水平档位的统一屏幕几何：价格插值、价格投影与锚点 x 范围只有这一份实现。
 *
 * 所有档位工具（Fib 回撤/扩展/趋势扩展、江恩价格档位）都消费这里的函数，
 * 避免某个形状单独用屏幕线性插值或把线起点挪到右侧锚点。
 */

import { fromPriceSpace, toPriceSpace } from '../geometry/impl/priceSpace.js'
import type { PriceSpace } from '../geometry/types.js'
import type { DrawingProjection } from './types.js'

/**
 * 档位价格 = 基准价格 + ratio × 摆动幅度，幅度在 Pane 的价格空间内计算。
 *
 * 之所以要传摆动两端而不是价格差：价格差无法无损换算到对数空间
 * （ln(B) - ln(A) 不等于 ln(B - A)），必须在函数内部从头换算。
 * 线性轴展开后就是 base + ratio × (swingEnd - swingStart)；
 * 对数轴展开后是 base × (swingEnd / swingStart) ^ ratio。
 *
 * @param basePrice 档位基准价格（两点工具取第一锚点，趋势扩展取第三锚点）
 * @param swingStart 摆动起点价格
 * @param swingEnd 摆动终点价格
 * @param ratio 档位比例
 * @param space 当前 Pane 的价格运算空间
 * @returns 档位价格；任一价格在对数空间不可表示时为 NaN，由调用方跳过该档
 */
export function levelPrice(
  basePrice: number,
  swingStart: number,
  swingEnd: number,
  ratio: number,
  space: PriceSpace,
): number {
  const start = toPriceSpace(swingStart, space)
  const amplitude = toPriceSpace(swingEnd, space) - start
  return fromPriceSpace(toPriceSpace(basePrice, space) + amplitude * ratio, space)
}

/**
 * 把价格投影成屏幕 Y；不可投影时返回 null。
 *
 * @param projection 当前帧投影
 * @param price 档位价格
 * @returns 屏幕 Y 或 null
 */
export function projectPriceY(projection: DrawingProjection, price: number): number | null {
  const y = projection.yOf(price)
  return Number.isFinite(y) ? y : null
}

/**
 * 按逻辑索引插值后投影成屏幕 X；用于时间档位。
 *
 * @param projection 当前帧投影
 * @param firstIndex 起点逻辑索引
 * @param secondIndex 终点逻辑索引
 * @param ratio 档位比例
 * @returns 屏幕 X 或 null
 */
export function projectIndexAtRatio(
  projection: DrawingProjection,
  firstIndex: number,
  secondIndex: number,
  ratio: number,
): number | null {
  const x = projection.xOf(firstIndex + (secondIndex - firstIndex) * ratio)
  return Number.isFinite(x) ? x : null
}

/**
 * 一组锚点的屏幕 x 范围；任一锚点不可投影时返回 null。
 *
 * 档位线必须覆盖这个范围，0%/100% 档位才会穿过各自锚点。
 *
 * @param projection 当前帧投影
 * @param anchors 参与范围的锚点
 * @returns 左右边界或 null
 */
export function anchorXRange(
  projection: DrawingProjection,
  anchors: ReadonlyArray<{ readonly index: number }>,
): { readonly left: number; readonly right: number } | null {
  if (anchors.length === 0) return null
  let left = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  for (const anchor of anchors) {
    const x = projection.xOf(anchor.index)
    if (!Number.isFinite(x)) return null
    left = Math.min(left, x)
    right = Math.max(right, x)
  }
  return { left, right }
}
