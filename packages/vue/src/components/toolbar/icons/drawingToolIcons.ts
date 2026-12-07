/**
 * 绘图工具的展示图标表。
 *
 * 全部绘图工具统一使用自绘 SVG 规格，不再依赖图标库。
 * 自绘图标只允许描边 path、语义虚线与端点圆：无填充面、无箭头。
 */

import type { DrawingKind } from '@363045841yyt/klinechart-core/engine/drawing'
import { type Component, defineComponent, h } from 'vue'

/** 自绘图标共享的 SVG 属性；描边规格与 tabler 的 24×24 / 2px 保持一致。 */
const GLYPH_ATTRIBUTES = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
} as const

/** 自绘图标的一个端点圆；只用于锚点或中心标记。 */
interface DrawingIconDot {
  readonly cx: number
  readonly cy: number
  readonly r: number
}

/** 自绘图标规格：描边路径 + 可选语义虚线 + 可选端点圆。 */
export interface DrawingIconSpec {
  readonly paths: readonly string[]
  /** 与图元线型一致的语义虚线；目前只用于回归中轨。 */
  readonly dashedPaths?: readonly string[]
  readonly dots?: readonly DrawingIconDot[]
}

/** 构造端点圆。 */
const dot = (cx: number, cy: number, r = 1.6): DrawingIconDot => ({ cx, cy, r })

/** 构造图标规格；虚线只用于与图元一致的语义线。 */
const icon = (
  paths: readonly string[],
  dots: readonly DrawingIconDot[] = [],
  dashedPaths: readonly string[] = [],
): DrawingIconSpec => ({
  paths,
  ...(dots.length === 0 ? {} : { dots }),
  ...(dashedPaths.length === 0 ? {} : { dashedPaths }),
})

/** 语义虚线的节奏；与 24×24 图标放在一起时仍能分辨出断点。 */
const DASHED_STROKE = '3 3'

/**
 * 把图标规格包成一个组件。
 *
 * 规格只允许描边 path、语义虚线与端点圆：调用方无法混入填充面或箭头，
 * 图标语言由类型而不是约定保证。
 */
function glyph(spec: DrawingIconSpec): Component {
  return defineComponent({
    name: 'DrawingToolGlyph',
    inheritAttrs: false,
    setup:
      (_props, { attrs }) =>
      () =>
        h('svg', { ...GLYPH_ATTRIBUTES, ...attrs }, [
          ...spec.paths.map((d, index) => h('path', { key: `path-${index}`, d })),
          ...(spec.dashedPaths ?? []).map((d, index) =>
            h('path', {
              key: `dashed-${index}`,
              d,
              'stroke-dasharray': DASHED_STROKE,
            }),
          ),
          ...(spec.dots ?? []).map(({ cx, cy, r }, index) =>
            h('circle', {
              key: `dot-${index}`,
              cx,
              cy,
              r,
              fill: 'currentColor',
              stroke: 'none',
            }),
          ),
        ]),
  })
}

/** 趋势线：斜线 + 两个定义点。 */
const TREND_LINE_ICON = icon(['M5 19L19 5'], [dot(5, 19), dot(19, 5)])

/** 射线：起点圆 + 向右上无限延伸。 */
const RAY_ICON = icon(['M5 19L21 3'], [dot(5, 19)])

/** 延长线：整条线穿出边界，两个定义点在中间。 */
const EXTENDED_LINE_ICON = icon(['M3 21L21 3'], [dot(9, 15), dot(15, 9)])

/** 水平线：有限跨度 + 两个端点。 */
const HORIZONTAL_LINE_ICON = icon(['M5 12H19'], [dot(5, 12), dot(19, 12)])

/** 水平射线：起点圆 + 向右延伸。 */
const HORIZONTAL_RAY_ICON = icon(['M5 12H21'], [dot(5, 12)])

/** 垂直线：有限跨度 + 两个端点。 */
const VERTICAL_LINE_ICON = icon(['M12 5V19'], [dot(12, 5), dot(12, 19)])

/** 十字线：四臂在中心留空 + 中心圆。 */
const CROSS_LINE_ICON = icon(['M12 3V8', 'M12 16V21', 'M3 12H8', 'M16 12H21'], [dot(12, 12, 1.4)])

/** 信息线：45° 斜线 + 两个端点 + 与斜线同角度的读数框。 */
const INFO_LINE_ICON = icon(
  ['M4 20L20 4', 'M13.2 4.3L15.8 6.8L10.8 11.8L8.3 9.2Z'],
  [dot(4, 20), dot(20, 4)],
)

/** 趋势角度：横线长度等于斜线在横线上的投影，斜线为 45°。 */
const TREND_ANGLE_ICON = icon(
  ['M4 19H17', 'M4 19L17 6', 'M9 19A5 5 0 0 0 7.5 15.5'],
  [dot(4, 19), dot(17, 6)],
)

/** 平滑顶底：水平边 + 斜边；两条线各带两个端点圆，斜边复用趋势线端点。 */
const FLAT_LINE_ICON = icon(
  ['M4 2H20', 'M4 18L20 6'],
  [dot(4, 2), dot(20, 2), dot(4, 18), dot(20, 6)],
)

/** 回归趋势：两条实线上下轨 + 中轨虚线；中轨不画端点圆。 */
const REGRESSION_CHANNEL_ICON = icon(
  ['M5 16L19 2', 'M5 22L19 8'],
  [],
  ['M5 19L19 5'],
)

/** 江恩箱：价格/时间网格 + 一条对角线；外框与江恩方同为 16×16 正方形。 */
const GANN_BOX_PATHS = [
  'M4 4H20V20H4Z',
  'M9.3 4V20M14.7 4V20M4 9.3H20M4 14.7H20',
  'M4 20L20 4',
] as const

/** 江恩扇：从同一原点发出的多条射线；端点包络为 16×16 正方形。 */
const GANN_FAN_PATHS = ['M5 19H21M5 19L21 14M5 19L21 9M5 19L21 3M5 19L13 3'] as const

/** 江恩方：网格 + 角度线 + 同心四分之一椭圆。 */
const GANN_SQUARE_PATHS = [
  'M4 4H20V20H4Z',
  'M4 20L20 4',
  'M12 20A8 8 0 0 0 4 12',
  'M20 20A16 16 0 0 0 4 4',
  'M4 20L20 12M4 20L12 4',
] as const

/** 推动浪：五个顶点的上涨折线。 */
const ELLIOTT_IMPULSE_PATHS = ['M3 18L7 8L11 14L15 4L21 9'] as const

/** 调整浪：三个顶点的回调折线。 */
const ELLIOTT_CORRECTION_PATHS = ['M4 18L12 6L20 16'] as const

/** XABCD：五个顶点的完整折线。 */
const XABCD_PATHS = ['M3 18L7 6L11 13L15 5L21 16'] as const

/** ABCD：四个顶点的折线。 */
const ABCD_PATHS = ['M4 18L9 6L14 15L20 5'] as const

/** 头肩：三峰轮廓，不加颈线或任何修饰线。 */
const HEAD_SHOULDERS_PATHS = ['M3 18L6 10L9 15L12 4L15 15L18 10L21 18'] as const

/** 测量框：上下边界 + 左右刻度 + 中线。 */
const DATE_PRICE_RANGE_PATHS = ['M4 4H20M4 20H20M6 4V20M18 4V20M6 12H18'] as const

/** 多空计划：上下两个等分矩形。 */
const POSITION_PATHS = ['M4 4H20V11H4Z', 'M4 13H20V20H4Z'] as const

/** 矩形：描边方框。 */
const RECTANGLE_ICON = icon(['M4 6H20V18H4Z'])

/** 文字：顶部横线 + 中线竖笔。 */
const LABEL_ICON = icon(['M5 6H19M12 6V19'])

/** 三角形：等腰三角轮廓。 */
const TRIANGLE_ICON = icon(['M12 4L20 19H4Z'])

/** 椭圆：水平长轴的标准椭圆。 */
const ELLIPSE_ICON = icon(['M3 12A9 6 0 1 0 21 12A9 6 0 1 0 3 12'])

/** 圆：正圆轮廓。 */
const CIRCLE_ICON = icon(['M12 4A8 8 0 1 0 12 20A8 8 0 1 0 12 4'])

/** 旋转矩形：Vela 的斜四边形。 */
const ROTATED_RECT_ICON = icon(['M5 14L9.5 5L19 10L14.5 19Z'])

/** 箭头：Vela 的折角 + 斜线。 */
const ARROW_ICON = icon(['M7 7H17V17', 'M7 17L17 7'])

/** 斐波那契回撤：四条水平档位线。 */
const FIB_RETRACEMENT_ICON = icon(['M3 5H21M3 10H21M3 14H21M3 19H21'])

/** 平行通道：Vela 的两条平行斜线。 */
const PARALLEL_CHANNEL_ICON = icon(['M3 16L21 8', 'M3 21L21 13'])

/** 不相交通道：Vela 的两条独立斜线，彼此不平行。 */
const DISJOINT_CHANNEL_ICON = icon(['M3 7L21 10', 'M3 18L21 14'])

/** 圆弧：Vela 的半圆弧 + 弦线，不带端点圆。 */
const ARC_ICON = icon(['M4 17A8 8 0 0 1 20 17', 'M4 17L20 17'])

/** 曲线：Vela 的二次贝塞尔曲线，两个端点用实心圆标记。 */
const CURVE_ICON = icon(['M4 18Q12 1 20 14'], [dot(4, 18), dot(20, 14)])

/** 二点斐波那契扩展：摆动 + 向右的目标线。 */
const FIB_EXTENSION_PATHS = ['M4 20L10 3L16 11', 'M16 7H21M16 11H21M16 15H21'] as const

/** 趋势斐波那契扩展：三点摆动 + 从 C 向右的目标线。 */
const FIB_EXTENSION_TREND_PATHS = ['M4 20L8 6L12 14L17 2', 'M17 6H22M17 10H22M17 14H22'] as const

/** 谐波形态：同一套 XABCD 笔画，用 C/D 的真实位置差异区分。 */
const GARTLEY_PATHS = ['M3 17L8 6L11 13L15 5L19 13'] as const
const BAT_PATHS = ['M3 16L8 5L11 12L15 4L19 18'] as const
const BUTTERFLY_PATHS = ['M3 14L8 5L11 12L15 4L20 20'] as const
const CRAB_PATHS = ['M3 12L8 4L11 11L15 3L21 21'] as const
const SHARK_PATHS = ['M3 15L8 5L11 12L17 4L20 12'] as const
const CYPHER_PATHS = ['M3 16L9 6L12 13L18 3L20 14'] as const

/** 自绘工具与线条工具的图标规格；测试据此校验 path/circle 契约。 */
export const DRAWING_TOOL_ICON_SPECS = {
  'trend-line': TREND_LINE_ICON,
  ray: RAY_ICON,
  'extended-line': EXTENDED_LINE_ICON,
  'horizontal-line': HORIZONTAL_LINE_ICON,
  'horizontal-ray': HORIZONTAL_RAY_ICON,
  'vertical-line': VERTICAL_LINE_ICON,
  'cross-line': CROSS_LINE_ICON,
  'info-line': INFO_LINE_ICON,
  trendangle: TREND_ANGLE_ICON,
  'flat-line': FLAT_LINE_ICON,
  'regression-channel': REGRESSION_CHANNEL_ICON,
  'parallel-channel': PARALLEL_CHANNEL_ICON,
  'disjoint-channel': DISJOINT_CHANNEL_ICON,
  'fib-retracement': FIB_RETRACEMENT_ICON,
  rectangle: RECTANGLE_ICON,
  arrow: ARROW_ICON,
  label: LABEL_ICON,
  triangle: TRIANGLE_ICON,
  ellipse: ELLIPSE_ICON,
  circle: CIRCLE_ICON,
  rotatedrect: ROTATED_RECT_ICON,
  arc: ARC_ICON,
  curve: CURVE_ICON,
  'gann-box': { paths: GANN_BOX_PATHS },
  'gann-fan': { paths: GANN_FAN_PATHS },
  'gann-square': { paths: GANN_SQUARE_PATHS },
  'elliott-impulse': { paths: ELLIOTT_IMPULSE_PATHS },
  'elliott-correction': { paths: ELLIOTT_CORRECTION_PATHS },
  xabcd: { paths: XABCD_PATHS },
  abcd: { paths: ABCD_PATHS },
  'head-shoulders': { paths: HEAD_SHOULDERS_PATHS },
  gartley: { paths: GARTLEY_PATHS },
  bat: { paths: BAT_PATHS },
  butterfly: { paths: BUTTERFLY_PATHS },
  crab: { paths: CRAB_PATHS },
  shark: { paths: SHARK_PATHS },
  cypher: { paths: CYPHER_PATHS },
  'date-price-range': { paths: DATE_PRICE_RANGE_PATHS },
  position: { paths: POSITION_PATHS },
  'fib-extension': { paths: FIB_EXTENSION_PATHS },
  'fib-extension-trend': { paths: FIB_EXTENSION_TREND_PATHS },
} as const satisfies Partial<Record<DrawingKind, DrawingIconSpec>>

/** 全部绘图工具的图标；每一项都由自绘规格生成。 */
export const DRAWING_TOOL_ICONS: Record<DrawingKind, Component> = {
  'trend-line': glyph(DRAWING_TOOL_ICON_SPECS['trend-line']),
  ray: glyph(DRAWING_TOOL_ICON_SPECS.ray),
  'extended-line': glyph(DRAWING_TOOL_ICON_SPECS['extended-line']),
  'horizontal-line': glyph(DRAWING_TOOL_ICON_SPECS['horizontal-line']),
  'horizontal-ray': glyph(DRAWING_TOOL_ICON_SPECS['horizontal-ray']),
  'vertical-line': glyph(DRAWING_TOOL_ICON_SPECS['vertical-line']),
  'cross-line': glyph(DRAWING_TOOL_ICON_SPECS['cross-line']),
  'info-line': glyph(DRAWING_TOOL_ICON_SPECS['info-line']),
  trendangle: glyph(DRAWING_TOOL_ICON_SPECS.trendangle),
  'parallel-channel': glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  'regression-channel': glyph(DRAWING_TOOL_ICON_SPECS['regression-channel']),
  'flat-line': glyph(DRAWING_TOOL_ICON_SPECS['flat-line']),
  'disjoint-channel': glyph(DRAWING_TOOL_ICON_SPECS['disjoint-channel']),
  'fib-retracement': glyph(DRAWING_TOOL_ICON_SPECS['fib-retracement']),
  rectangle: glyph(DRAWING_TOOL_ICON_SPECS.rectangle),
  arrow: glyph(DRAWING_TOOL_ICON_SPECS.arrow),
  label: glyph(DRAWING_TOOL_ICON_SPECS.label),
  triangle: glyph(DRAWING_TOOL_ICON_SPECS.triangle),
  ellipse: glyph(DRAWING_TOOL_ICON_SPECS.ellipse),
  circle: glyph(DRAWING_TOOL_ICON_SPECS.circle),
  arc: glyph(DRAWING_TOOL_ICON_SPECS.arc),
  curve: glyph(DRAWING_TOOL_ICON_SPECS.curve),
  rotatedrect: glyph(DRAWING_TOOL_ICON_SPECS.rotatedrect),
  'gann-box': glyph(DRAWING_TOOL_ICON_SPECS['gann-box']),
  'gann-fan': glyph(DRAWING_TOOL_ICON_SPECS['gann-fan']),
  'gann-square': glyph(DRAWING_TOOL_ICON_SPECS['gann-square']),
  'elliott-impulse': glyph(DRAWING_TOOL_ICON_SPECS['elliott-impulse']),
  'elliott-correction': glyph(DRAWING_TOOL_ICON_SPECS['elliott-correction']),
  xabcd: glyph(DRAWING_TOOL_ICON_SPECS.xabcd),
  abcd: glyph(DRAWING_TOOL_ICON_SPECS.abcd),
  'head-shoulders': glyph(DRAWING_TOOL_ICON_SPECS['head-shoulders']),
  gartley: glyph(DRAWING_TOOL_ICON_SPECS.gartley),
  bat: glyph(DRAWING_TOOL_ICON_SPECS.bat),
  butterfly: glyph(DRAWING_TOOL_ICON_SPECS.butterfly),
  crab: glyph(DRAWING_TOOL_ICON_SPECS.crab),
  shark: glyph(DRAWING_TOOL_ICON_SPECS.shark),
  cypher: glyph(DRAWING_TOOL_ICON_SPECS.cypher),
  'date-price-range': glyph(DRAWING_TOOL_ICON_SPECS['date-price-range']),
  position: glyph(DRAWING_TOOL_ICON_SPECS.position),
  'fib-extension': glyph(DRAWING_TOOL_ICON_SPECS['fib-extension']),
  'fib-extension-trend': glyph(DRAWING_TOOL_ICON_SPECS['fib-extension-trend']),
  'fib-fan': glyph(DRAWING_TOOL_ICON_SPECS['fib-retracement']),
  'fib-time-zones': glyph(DRAWING_TOOL_ICON_SPECS['horizontal-line']),
  'fib-channel': glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  'fib-speed-fan': glyph(DRAWING_TOOL_ICON_SPECS['trendangle']),
  'trend-fib-time': glyph(DRAWING_TOOL_ICON_SPECS['vertical-line']),
  'fib-circles': glyph(DRAWING_TOOL_ICON_SPECS.circle),
  'fib-arcs': glyph(DRAWING_TOOL_ICON_SPECS.arc),
  'fib-wedge': glyph(DRAWING_TOOL_ICON_SPECS.triangle),
  'fib-spiral': glyph(DRAWING_TOOL_ICON_SPECS.curve),
  pitchfork: glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  'schiff-pitchfork': glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  'modified-schiff-pitchfork': glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  'inside-pitchfork': glyph(DRAWING_TOOL_ICON_SPECS['parallel-channel']),
  note: glyph(DRAWING_TOOL_ICON_SPECS.label),
  callout: glyph(DRAWING_TOOL_ICON_SPECS.label),
  comment: glyph(DRAWING_TOOL_ICON_SPECS.label),
  'price-note': glyph(DRAWING_TOOL_ICON_SPECS.label),
  'price-label': glyph(DRAWING_TOOL_ICON_SPECS.label),
  signpost: glyph(DRAWING_TOOL_ICON_SPECS.label),
  'fair-value-gap': glyph(DRAWING_TOOL_ICON_SPECS.rectangle),
  'order-block': glyph(DRAWING_TOOL_ICON_SPECS.rectangle),
  liquidity: glyph(DRAWING_TOOL_ICON_SPECS['horizontal-line']),
  'arrow-mark-up': glyph(DRAWING_TOOL_ICON_SPECS.arrow),
  'arrow-mark-down': glyph(DRAWING_TOOL_ICON_SPECS.arrow),
  'flag-mark': glyph(DRAWING_TOOL_ICON_SPECS.label),
  'icon-stamp': glyph(DRAWING_TOOL_ICON_SPECS.label),
  dedekind: glyph(DRAWING_TOOL_ICON_SPECS.arc),
  sonic: glyph(DRAWING_TOOL_ICON_SPECS.circle),
  supersonic: glyph(DRAWING_TOOL_ICON_SPECS.circle),
  'golden-sonic': glyph(DRAWING_TOOL_ICON_SPECS.circle),
  'golden-supersonic': glyph(DRAWING_TOOL_ICON_SPECS.circle),
  'anchored-vwap': glyph(DRAWING_TOOL_ICON_SPECS.curve),
  'fixed-range-vp': glyph(DRAWING_TOOL_ICON_SPECS.rectangle),
  magnifier: glyph(DRAWING_TOOL_ICON_SPECS.rectangle),
}
