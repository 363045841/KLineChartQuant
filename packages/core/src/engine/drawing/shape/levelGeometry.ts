/**
 * 水平档位的统一屏幕几何：价格插值、价格投影与锚点 x 范围只有这一份实现。
 *
 * 所有档位工具（Fib 回撤/扩展/趋势扩展、江恩价格档位）都消费这里的函数，
 * 避免某个形状单独用屏幕线性插值或把线起点挪到右侧锚点。
 */

import type { LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingProjection } from './types.js'

/**
 * 档位价格 = 起点价格 + ratio × 幅度。
 *
 * @param basePrice 投影起点的价格
 * @param move 起点到终点的价格差
 * @param ratio 档位比例
 * @returns 档位对应的价格
 */
export function levelPrice(basePrice: number, move: number, ratio: number): number {
  return basePrice + move * ratio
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
 * @param extend 延伸语义；声明延伸的一侧取绘图区边缘
 * @returns 左右边界或 null
 */
export function anchorXRange(
  projection: DrawingProjection,
  anchors: ReadonlyArray<{ readonly index: number }>,
  extend: LineExtend = 'none',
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
  return {
    left: extend === 'left' || extend === 'both' ? 0 : left,
    right: extend === 'right' || extend === 'both' ? projection.plotWidth : right,
  }
}
