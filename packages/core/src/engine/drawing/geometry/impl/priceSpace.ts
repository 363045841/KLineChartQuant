/**
 * 价格空间换算：把价格按当前坐标轴的度量映射到可做算术的空间，再映射回价格。
 *
 * 对数轴上「等距」是等比例而不是等差价。斐波那契档位的价格插值必须在运算空间里
 * 完成再转回价格，否则档位线会与对数刻度的位置对不上。
 */

import { ScaleType } from '@/foundation/types/scaleType.js'
import type { PriceSpace } from '../types.js'

/**
 * 价格 → 运算空间的值。
 *
 * 对数轴返回价格的自然对数；与坐标轴使用的 `log10(price) + 常量` 只差一个正的
 * 常数因子，等距、斜率相反数这类仿射不变的性质不受影响。
 *
 * 对数空间只接受正价格：`Math.log(0)` 得到 -Infinity、负价得到 NaN，两者都会
 * 把后续算术污染成非有限值，所以统一归一为 NaN，由调用方按「无法计算」跳过。
 * 不做线性回退，避免同一条几何里混用两套空间口径。
 *
 * @param value 价格
 * @param space 运算空间
 * @returns 空间内的值；对数空间下非正价格为 NaN
 */
export function toPriceSpace(value: number, space: PriceSpace): number {
  if (space === 'log') return value > 0 ? Math.log(value) : Number.NaN
  return value
}

/**
 * 运算空间的值 → 价格。
 * @param value 空间内的值
 * @param space 运算空间
 * @returns 价格
 */
export function fromPriceSpace(value: number, space: PriceSpace): number {
  return space === 'log' ? Math.exp(value) : value
}

/**
 * 坐标轴类型 → 运算空间。
 * @param scaleType 坐标轴类型
 * @returns 对数轴为 'log'，其余（线性、百分比）按价格本身运算
 */
export function priceSpaceOf(scaleType: ScaleType): PriceSpace {
  return scaleType === ScaleType.Log ? 'log' : 'price'
}
