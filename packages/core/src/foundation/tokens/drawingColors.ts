// 本文件定义绘图工具缺省颜色令牌。
//
// 颜色只在这里声明：图元样式、江恩档位、谐波校验色全部引用这里的具名常量，
// 业务组件与形状定义不再散落颜色字面量。

/** 图元未显式指定描边色时的缺省描边。 */
export const DEFAULT_DRAWING_STROKE = '#2962ff'

/** 通道类图元的缺省填充透明度；只用于生成带 alpha 的默认填充色。 */
export const DEFAULT_DRAWING_FILL_ALPHA = 0.1

/** 斐波那契相邻档位之间的填充透明度；与 Vela 的 0.06 对齐。 */
export const FIB_FILL_ALPHA = 0.06

/** 江恩与斐波那契档位使用的有序调色板。 */
export const DRAWING_LEVEL_COLORS = Object.freeze({
  red: '#ef5350',
  orange: '#ff9800',
  amber: '#fbc02d',
  green: '#66bb6a',
  unity: '#2962ff',
  teal: '#26a69a',
  blue: '#42a5f5',
  aqua: '#00bcd4',
  purple: '#ab47bc',
  pink: '#ec407a',
  /** 边界档位（0/1/2/3）：构造基准，不是信号。 */
  anchor: '#b2b5be',
})

/** 江恩档位与旧 Fib `number[]` 迁移使用的有序调色板。 */
export const DRAWING_LEVEL_PALETTE: readonly string[] = Object.freeze(
  Object.values(DRAWING_LEVEL_COLORS),
)

/** 谐波形态比例校验的通过/不通过颜色。 */
export const DRAWING_VALIDATION_COLORS = Object.freeze({
  valid: '#26a69a',
  invalid: '#ef5350',
})

/** 交易方向色：上涨/盈利与下跌/亏损。 */
export const DRAWING_DIRECTION_COLORS = Object.freeze({
  up: '#26a69a',
  down: '#ef5350',
})

/** 绘图引导色：锚点竖线、短水平虚线与锚点坐标文本共用的中性灰。 */
export const DRAWING_GUIDE_COLOR = '#787b86'
