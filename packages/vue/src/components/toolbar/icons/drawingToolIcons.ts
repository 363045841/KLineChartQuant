/**
 * 绘图工具的展示图标表。
 *
 * 旧工具沿用既有 tabler 图标；新增工具与江恩/形态分组使用自绘 SVG 路径。
 * 自绘图标只允许 path：无填充、无圆点、无虚线、无箭头，渲染器也不提供这些能力。
 */

import type { DrawingGroupId, DrawingKind } from '@363045841yyt/klinechart-core/engine/drawing'
import { type Component, defineComponent, h } from 'vue'
import IconTablerAlignJustified from '~icons/tabler/align-justified'
import IconTablerAngle from '~icons/tabler/angle'
import IconTablerArrowRight from '~icons/tabler/arrow-right'
import IconTablerArrowUpRight from '~icons/tabler/arrow-up-right'
import IconTablerArrowsHorizontal from '~icons/tabler/arrows-horizontal'
import IconTablerChartDots3 from '~icons/tabler/chart-dots-3'
import IconTablerChartLine from '~icons/tabler/chart-line'
import IconTablerCircle from '~icons/tabler/circle'
import IconTablerEqual from '~icons/tabler/equal'
import IconTablerInfoCircle from '~icons/tabler/info-circle'
import IconTablerMinus from '~icons/tabler/minus'
import IconTablerMinusVertical from '~icons/tabler/minus-vertical'
import IconTablerOvalVertical from '~icons/tabler/oval-vertical'
import IconTablerPlus from '~icons/tabler/plus'
import IconTablerRectangleVertical from '~icons/tabler/rectangle-vertical'
import IconTablerShape from '~icons/tabler/shape'
import IconTablerTriangle from '~icons/tabler/triangle'
import IconTablerTypography from '~icons/tabler/typography'
import IconTablerVectorBezier2 from '~icons/tabler/vector-bezier-2'
import IconTablerVectorBezierArc from '~icons/tabler/vector-bezier-arc'
import IconTablerX from '~icons/tabler/x'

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

/**
 * 把纯 path 数据包成一个图标组件。
 *
 * 只接受字符串路径：调用方无法混入 fill、circle、dasharray 或箭头，
 * 图标语言由类型而不是约定保证。
 */
function glyph(paths: readonly string[]): Component {
  return defineComponent({
    name: 'DrawingToolGlyph',
    inheritAttrs: false,
    setup: (_props, { attrs }) => () =>
      h(
        'svg',
        { ...GLYPH_ATTRIBUTES, ...attrs },
        paths.map((d, index) => h('path', { key: index, d })),
      ),
  })
}

/** 江恩箱：价格/时间网格 + 一条对角线。 */
const GANN_BOX_PATHS = [
  'M4 5H20V19H4Z',
  'M9.3 5V19M14.7 5V19M4 9.7H20M4 14.3H20',
  'M4 19L20 5',
] as const

/** 江恩扇：从同一原点发出的多条射线。 */
const GANN_FAN_PATHS = [
  'M5 19H21M5 19L21 14M5 19L21 9M5 19L21 4M5 19L13 4',
] as const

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

/** 谐波形态：同一套 XABCD 笔画，用 C/D 的真实位置差异区分。 */
const GARTLEY_PATHS = ['M3 17L8 6L11 13L15 5L19 13'] as const
const BAT_PATHS = ['M3 16L8 5L11 12L15 4L19 18'] as const
const BUTTERFLY_PATHS = ['M3 14L8 5L11 12L15 4L20 20'] as const
const CRAB_PATHS = ['M3 12L8 4L11 11L15 3L21 21'] as const
const SHARK_PATHS = ['M3 15L8 5L11 12L17 4L20 12'] as const
const CYPHER_PATHS = ['M3 16L9 6L12 13L18 3L20 14'] as const

/** 江恩分组：网格 + 角度扇。 */
const GANN_GROUP_PATHS = ['M4 4H20V20H4Z', 'M4 20L20 4M4 20L20 12M4 20L12 4'] as const

/** 形态分组：一个完整的 XABCD 折线。 */
const PATTERNS_GROUP_PATHS = ['M3 18L7 6L11 13L15 5L21 16'] as const

/** 自绘工具的路径数据；测试据此校验每个新工具都有非空纯 path 图标。 */
export const DRAWING_TOOL_ICON_PATHS = {
  'gann-box': GANN_BOX_PATHS,
  'gann-fan': GANN_FAN_PATHS,
  'gann-square': GANN_SQUARE_PATHS,
  'elliott-impulse': ELLIOTT_IMPULSE_PATHS,
  'elliott-correction': ELLIOTT_CORRECTION_PATHS,
  xabcd: XABCD_PATHS,
  abcd: ABCD_PATHS,
  'head-shoulders': HEAD_SHOULDERS_PATHS,
  gartley: GARTLEY_PATHS,
  bat: BAT_PATHS,
  butterfly: BUTTERFLY_PATHS,
  crab: CRAB_PATHS,
  shark: SHARK_PATHS,
  cypher: CYPHER_PATHS,
} as const satisfies Partial<Record<DrawingKind, readonly string[]>>

/** 全部绘图工具的图标；旧工具沿用桌面已有的专用图标。 */
export const DRAWING_TOOL_ICONS: Record<DrawingKind, Component> = {
  'trend-line': IconTablerChartLine,
  ray: IconTablerArrowUpRight,
  'extended-line': IconTablerArrowsHorizontal,
  'horizontal-line': IconTablerMinus,
  'horizontal-ray': IconTablerArrowRight,
  'vertical-line': IconTablerMinusVertical,
  'cross-line': IconTablerPlus,
  'info-line': IconTablerInfoCircle,
  trendangle: IconTablerAngle,
  'parallel-channel': IconTablerEqual,
  'regression-channel': IconTablerChartDots3,
  'flat-line': IconTablerAngle,
  'disjoint-channel': IconTablerX,
  'fib-retracement': IconTablerAlignJustified,
  rectangle: IconTablerShape,
  arrow: IconTablerArrowUpRight,
  label: IconTablerTypography,
  triangle: IconTablerTriangle,
  ellipse: IconTablerOvalVertical,
  circle: IconTablerCircle,
  arc: IconTablerVectorBezierArc,
  curve: IconTablerVectorBezier2,
  rotatedrect: IconTablerRectangleVertical,
  'gann-box': glyph(GANN_BOX_PATHS),
  'gann-fan': glyph(GANN_FAN_PATHS),
  'gann-square': glyph(GANN_SQUARE_PATHS),
  'elliott-impulse': glyph(ELLIOTT_IMPULSE_PATHS),
  'elliott-correction': glyph(ELLIOTT_CORRECTION_PATHS),
  xabcd: glyph(XABCD_PATHS),
  abcd: glyph(ABCD_PATHS),
  'head-shoulders': glyph(HEAD_SHOULDERS_PATHS),
  gartley: glyph(GARTLEY_PATHS),
  bat: glyph(BAT_PATHS),
  butterfly: glyph(BUTTERFLY_PATHS),
  crab: glyph(CRAB_PATHS),
  shark: glyph(SHARK_PATHS),
  cypher: glyph(CYPHER_PATHS),
}

/** 绘图分组图标；江恩与形态使用同一套纯线条语言。 */
export const DRAWING_GROUP_ICONS: Record<DrawingGroupId, Component> = {
  lines: IconTablerChartLine,
  channels: IconTablerEqual,
  annotations: IconTablerShape,
  shapes: IconTablerTriangle,
  gann: glyph(GANN_GROUP_PATHS),
  patterns: glyph(PATTERNS_GROUP_PATHS),
}
