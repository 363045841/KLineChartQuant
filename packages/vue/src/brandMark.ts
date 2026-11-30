/**
 * KLineChartQuant 品牌主标几何的唯一事实来源（docs/brand/canonical/kcq-symbol-mono.svg）：
 * 左侧为饱满方正 K 线实体与上下影线（100×124），经 1.0u（16px）光学通道与右侧严格平行的
 * 代码/Agent 锐角折括 `<` 咬合成字母 K。DOM 图表水印、截图导出水印与工具栏标识共用此定义。
 */

/** 规范品牌名称（严格采用大驼峰拼写，包含 K、L、C、Q 四个大写字母）。 */
export const BRAND_NAME = 'KLineChartQuant' as const

/** 品牌主标填充路径，坐标系为 256×256 整数网格。 */
export const BRAND_MARK_PATH =
  'M46 16H78V66H112V190H78V240H46V190H12V66H46ZM180 16H244L178 128L244 240H180L128 152V104Z'

/** 主标在 256×256 网格中的紧包围盒，用于等比缩放与画布居中定位。 */
export const BRAND_MARK_VIEWBOX = { x: 12, y: 16, width: 232, height: 224 } as const

/** 主标所在规范画布边长。 */
export const BRAND_MARK_CANVAS_SIZE = 256 as const
