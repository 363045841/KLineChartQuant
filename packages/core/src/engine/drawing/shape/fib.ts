/**
 * 斐波那契族形状：回撤、扩展与趋势扩展。
 *
 * 三种工具共享完整档位梯子、显示开关与同一条水平档位几何；比例只参与价格
 * 插值，档位身份是数组索引。回撤额外支持反转方向。
 *
 * 锚点视觉与档位共用同一份投影：相邻锚点连成折线，每个锚点画一条 0%~100%
 * 竖直引导线、一条 ±12px 短水平虚线，选中态再显示日期与价格读数。
 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import type { SettingsPatch, SettingsPreset } from '@/foundation/settings/index.js'
import { formatPriceText } from '@/foundation/format/quoteText.js'
import type { Point } from '@/foundation/geometry/index.js'
import {
  DEFAULT_DRAWING_FONT_SIZE,
  DRAWING_GUIDE_COLOR,
  DRAWING_LEVEL_COLORS,
  FIB_FILL_ALPHA,
  withAlpha,
} from '@/foundation/tokens/index.js'
import { fibLabelTarget } from '../geometry/impl/fibLevels.js'
import {
  measureTextBlock,
  resolveAnchorCoordinateLayout,
  resolveFibLabelLayout,
} from '../geometry/impl/labelLayout.js'
import { resolvedAnchorTime } from '../geometry/impl/drawingFrame.js'
import type { DrawingKind, ResolvedDrawingAnchor, ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  isDegenerate,
  pointAnchorSpec,
  pointAnchors,
  projectPoint,
} from './base.js'
import { anchorXRange, levelPrice, logarithmicLevelPrice, projectPriceY } from './levelGeometry.js'
import { defineParams } from './params.js'
import {
  createLevelListCodec,
  withLevelParams,
  type DrawingLevel,
  level,
  parseDrawingLevel,
} from './levels.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  StyleSpec,
  TypedParamsCodec,
} from './types.js'

/** 档位文字靠左还是靠右。 */
type FibLabelSide = 'left' | 'right'

/** 所有 Fib 水平的共同参数。 */
export type FibLevelsParams = {
  levels: DrawingLevel[]
  showRatios: boolean
  showPrices: boolean
  background: boolean
  labelSide: FibLabelSide
  /** 中间档位是否按对数价格（等比）插值；关闭时按价格差插值。 */
  logScale: boolean
}

/** 回撤额外声明方向；`reverse` 为 false 时 0 档落在第二个锚点。 */
type FibRetracementParams = FibLevelsParams & {
  reverse: boolean
}

/** 完整回撤梯子；未启用的档位保留在列表里。 */
const RETRACEMENT_LADDER: readonly number[] = [
  0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 0.886, 1, 1.272, 1.414, 1.618, 2, 2.272,
  2.414, 2.618, 3, 3.272, 3.618, 4.236, 4.618, -0.272, -0.618, -1,
]

/** 扩展梯子：摆动之外的投射；不包含回撤方向的负比例。 */
const EXTENSION_LADDER: readonly number[] = [
  0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.414, 1.618, 2, 2.272, 2.414, 2.618, 3,
  3.272, 3.618, 4.236, 4.618,
]

/** OTE 梯子：0.62–0.79 入场区与摆动之外的投射。 */
const OTE_LADDER: readonly number[] = [
  0, 0.236, 0.382, 0.5, 0.62, 0.705, 0.79, 0.886, 1, 1.272, 1.414, 1.618, 2, 2.618, 3,
  3.618, 4.236, 4.618, -0.27, -0.62, -1, -1.5, -2, -2.5,
]

/** 趋势扩展保持 Vela 的子集，不铺完整梯子。 */
const TREND_LADDER: readonly number[] = [0, 0.382, 0.5, 0.618, 1, 1.618, 2.618]

/** 默认启用集合。 */
const CLASSIC_ENABLED: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const EXTENSION_ENABLED: readonly number[] = [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618]

/** 与 Vela「扩展」预设一致的启用集合；工具默认值仍保持工具自身的默认档位。 */
const PRESET_EXTENSION_ENABLED: readonly number[] = [
  0, 1, 1.272, 1.414, 1.618, 2, 2.618, 3.618, 4.236,
]
const OTE_ENABLED: readonly number[] = [0, 0.5, 0.62, 0.705, 0.79, 1, -0.27, -0.62]

/** 比例 → 颜色的唯一约定；边界比例读作中性基准，其余按斐波那契惯例取色。 */
const FIB_RATIO_COLORS: ReadonlyMap<number, string> = new Map<number, string>([
  [0, DRAWING_LEVEL_COLORS.anchor],
  [0.125, DRAWING_LEVEL_COLORS.red],
  [0.236, DRAWING_LEVEL_COLORS.red],
  [0.25, DRAWING_LEVEL_COLORS.red],
  [0.382, DRAWING_LEVEL_COLORS.orange],
  [0.5, DRAWING_LEVEL_COLORS.green],
  [0.618, DRAWING_LEVEL_COLORS.teal],
  [0.705, DRAWING_LEVEL_COLORS.amber],
  [0.75, DRAWING_LEVEL_COLORS.blue],
  [0.786, DRAWING_LEVEL_COLORS.blue],
  [0.886, DRAWING_LEVEL_COLORS.purple],
  [1, DRAWING_LEVEL_COLORS.anchor],
  [1.272, DRAWING_LEVEL_COLORS.blue],
  [1.382, DRAWING_LEVEL_COLORS.orange],
  [1.414, DRAWING_LEVEL_COLORS.aqua],
  [1.618, DRAWING_LEVEL_COLORS.red],
  [2, DRAWING_LEVEL_COLORS.anchor],
  [2.272, DRAWING_LEVEL_COLORS.purple],
  [2.382, DRAWING_LEVEL_COLORS.orange],
  [2.414, DRAWING_LEVEL_COLORS.pink],
  [2.618, DRAWING_LEVEL_COLORS.orange],
  [3, DRAWING_LEVEL_COLORS.anchor],
  [3.272, DRAWING_LEVEL_COLORS.red],
  [3.618, DRAWING_LEVEL_COLORS.purple],
  [4.236, DRAWING_LEVEL_COLORS.green],
  [4.618, DRAWING_LEVEL_COLORS.pink],
  [-0.27, DRAWING_LEVEL_COLORS.aqua],
  [-0.272, DRAWING_LEVEL_COLORS.aqua],
  [-0.62, DRAWING_LEVEL_COLORS.blue],
  [-0.618, DRAWING_LEVEL_COLORS.blue],
  [-1, DRAWING_LEVEL_COLORS.aqua],
  [-1.5, DRAWING_LEVEL_COLORS.purple],
  [-2, DRAWING_LEVEL_COLORS.purple],
  [-2.5, DRAWING_LEVEL_COLORS.pink],
])

/** 命名预设；reverse 与 Vela 一致：false 时 0 档在第二个锚点。 */
interface FibPreset {
  readonly id: 'classic' | 'extension' | 'ote'
  readonly label: string
  readonly reverse: boolean
  readonly levels: readonly DrawingLevel[]
}

/** 构造梯子：每个比例都要有确定颜色，缺失直接暴露配置错误。 */
export function fibLadder(
  ratios: readonly number[],
  enabled: readonly number[],
  colors: Readonly<Record<string, string>> = {},
): readonly DrawingLevel[] {
  const on = new Set(enabled)
  return ratios.map((ratio) => {
    const color = colors[String(ratio)] ?? FIB_RATIO_COLORS.get(ratio)
    if (!color) throw new Error(`Missing Fib level color for ratio ${ratio}`)
    return level(ratio, color, on.has(ratio))
  })
}

/** 预设与默认档位共用的三套集合。 */
const FIB_PRESETS: readonly FibPreset[] = [
  {
    id: 'classic',
    label: '经典',
    reverse: false,
    levels: fibLadder(RETRACEMENT_LADDER, CLASSIC_ENABLED),
  },
  {
    id: 'extension',
    label: '扩展',
    reverse: true,
    levels: fibLadder(RETRACEMENT_LADDER, PRESET_EXTENSION_ENABLED),
  },
  {
    id: 'ote',
    label: 'OTE',
    reverse: false,
    levels: fibLadder(OTE_LADDER, OTE_ENABLED, {
      '0.62': DRAWING_LEVEL_COLORS.amber,
      '0.79': DRAWING_LEVEL_COLORS.amber,
    }),
  },
]

/** 预设一次写入档位与方向，历史仍是一条 patch。 */
function presetPatch(preset: FibPreset): SettingsPatch {
  return {
    'params.levels': preset.levels.map((entry) => ({ ...entry })),
    'params.reverse': preset.reverse,
  }
}

const FIB_DISPLAY = {
  showRatios: { kind: 'boolean', label: '显示比例', defaultValue: true, group: '档位显示', tab: DRAWING_SETTING_TAB.text },
  showPrices: { kind: 'boolean', label: '显示价格', defaultValue: true, group: '档位显示', tab: DRAWING_SETTING_TAB.text },
  background: { kind: 'boolean', label: '背景填充', defaultValue: true, group: '档位显示' },
} as const
const FIB_LABEL_SIDE = { kind: 'select', label: '标签位置', defaultValue: 'left', group: '档位显示', tab: DRAWING_SETTING_TAB.text, options: [
  { value: 'left', label: '靠左' }, { value: 'right', label: '靠右' },
] } as const
/** 档位价格的计算口径；每图独立，默认按价格差。 */
const FIB_CALC = {
  logScale: {
    kind: 'boolean',
    label: '基于对数价格',
    defaultValue: false,
    group: '档位计算',
    requiresLogScale: true,
    tooltip: '勾选后中间档位按等比插值；仅在对数轴下生效，其他轴按价格差计算。',
  },
} as const

/** 构造 Fib 水平参数 codec；显示参数与档位共用同一次解析。 */
interface FibLevelsCodecOptions {
  readonly kind: DrawingKind
  readonly defaults: readonly DrawingLevel[]
  readonly legacyNumbers?: boolean
}

function fibLadderCodec(options: FibLevelsCodecOptions) {
  const { kind } = options
  return createLevelListCodec<DrawingLevel>({
    kind,
    defaults: options.defaults,
    parseLevel: parseDrawingLevel,
    colorForRatio: (ratio) => FIB_RATIO_COLORS.get(ratio),
    labelEditable: false,
    layout: 'cells',
    ...(options.legacyNumbers === true ? { legacyNumbers: true } : {}),
  })

}

function createFibLevelsCodec(options: FibLevelsCodecOptions): TypedParamsCodec<FibLevelsParams> {
  return withLevelParams(fibLadderCodec(options), defineParams(options.kind, { ...FIB_DISPLAY, ...FIB_CALC, labelSide: FIB_LABEL_SIDE }))
}

/** 回撤在水平参数上追加方向；旧文档缺方向时保留「0 档在第一个锚点」。 */
function createFibRetracementCodec(
  options: FibLevelsCodecOptions,
): TypedParamsCodec<FibRetracementParams> {
  const base = withLevelParams(fibLadderCodec(options), defineParams(options.kind, {
    ...FIB_DISPLAY,
    ...FIB_CALC,
    reverse: { kind: 'boolean', label: '反转', defaultValue: false, group: '档位显示' },
    labelSide: FIB_LABEL_SIDE,
  }))
  const baseMigrate = base.migrate
  return {
    ...base,
    migrate: (raw) => (baseMigrate ?? base.parse)({ ...raw, reverse: raw.reverse === undefined ? true : raw.reverse }),
  }
}

/**
 * 按参数口径取档位价格：档位线与锚点竖线共用这一份公式。
 *
 * @param params 已解析的 Fib 参数（决定对数或线性插值）
 * @param basePrice 0% 档位基准价格
 * @param swingStart 摆动起点价格
 * @param swingEnd 摆动终点价格
 * @param ratio 档位比例
 * @returns 档位价格；对数口径输入非正时为 NaN
 */
function fibLevelPrice(
  params: FibLevelsParams,
  basePrice: number,
  swingStart: number,
  swingEnd: number,
  ratio: number,
): number {
  return params.logScale
    ? logarithmicLevelPrice(basePrice, swingStart, swingEnd, ratio)
    : levelPrice(basePrice, swingEnd - swingStart, ratio)
}

/**
 * 一组 Fib 水平档位线的统一几何：价格插值、y 投影、线跨锚点范围、文字与填充。
 *
 * @param params 已解析的 Fib 参数
 * @param basePrice 档位基准价格（两点工具取第一锚点，趋势扩展取第三锚点）
 * @param swingStart 摆动起点价格
 * @param swingEnd 摆动终点价格
 * @param range 线的左右像素范围（可被延伸扩展到绘图区边缘）
 * @param projection 当前帧投影
 * @returns 线段、文字、填充带与参与价格范围的档位价格
 */
function fibLevelGeometry(
  params: FibLevelsParams,
  basePrice: number,
  swingStart: number,
  swingEnd: number,
  range: { readonly left: number; readonly right: number },
  projection: DrawingProjection,
): {
  segments: ShapeSegment[]
  texts: ShapeText[]
  areas: ShapeArea[]
  prices: number[]
} {
  const segments: ShapeSegment[] = []
  const texts: ShapeText[] = []
  const areas: ShapeArea[] = []
  const prices: number[] = []
  const lines: Array<{ ratio: number; color: string; y: number }> = []
  const { levels, showRatios, showPrices, background, labelSide } = params
  for (const [index, entry] of levels.entries()) {
    if (!entry.enabled) continue
    const price = fibLevelPrice(params, basePrice, swingStart, swingEnd, entry.ratio)
    // 对数口径无法表示非正价格；跳过该档，不让 NaN 污染绘制与自动范围。
    if (!Number.isFinite(price)) continue
    const y = projectPriceY(projection, price)
    if (y === null) continue
    prices.push(price)
    lines.push({ ratio: entry.ratio, color: entry.color, y })
    segments.push({
      a: { x: range.left, y },
      b: { x: range.right, y },
      labelTarget: fibLabelTarget(index),
      style: { stroke: entry.color },
    })
    const text =
      showRatios && showPrices
        ? `${entry.ratio} (${formatPriceText(price)})`
        : showRatios
          ? String(entry.ratio)
          : showPrices
            ? formatPriceText(price)
            : null
    if (text !== null) {
      const layout = resolveFibLabelLayout(range.left, range.right, y, labelSide)
      texts.push({
        value: text,
        point: layout.point,
        baseline: layout.baseline,
        align: layout.align,
        style: { textColor: entry.color },
      })
    }
  }
  if (!background) return { segments, texts, areas, prices }
  // 填充与档位列表顺序无关：按 ratio 升序连接相邻档位，颜色取较高档位，透明度统一。
  const sorted = [...lines].sort((left, right) => left.ratio - right.ratio)
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1]!
    const current = sorted[index]!
    const top = Math.min(previous.y, current.y)
    const bottom = Math.max(previous.y, current.y)
    areas.push({
      points: [
        { x: range.left, y: top },
        { x: range.right, y: top },
        { x: range.right, y: bottom },
        { x: range.left, y: bottom },
      ],
      style: { fill: withAlpha(current.color, FIB_FILL_ALPHA) },
    })
  }
  return { segments, texts, areas, prices }
}

/** 锚点短水平引线的半长（px）；只做局部标记，不制造长距离命中热区。 */
export const FIB_ANCHOR_LEAD_HALF_LENGTH = 12

/** 多行文字分隔符：绘图管线把换行写成字面量换行码（反斜杠加 n），渲染侧按它拆行。 */
const TEXT_LINE_SEPARATOR = '\\n'

/**
 * 锚点视觉：连线、竖直引导线、短水平虚线，以及仅选中/预览产出的坐标读数。
 *
 * 连线表达取点顺序，与竖线、短虚线共用引导色并按虚线绘制，不继承图元描边；
 * 竖线把每个锚点与 0%/100% 两个档位对齐，端点走与档位线同一份价格投影；
 * 水平虚线只画 ±12px 的短引线，避免长距离热区抢走档位线与相邻图元的点击；
 * 坐标文字只在选中态与创建预览产出，放入独立的 selectionTexts 通道，不进入命中几何。
 *
 * @param anchors 参与图元的已解析锚点，按取点顺序
 * @param basePrice 0% 档位的基准价格（两点工具取第一锚点，趋势扩展取第三锚点）
 * @param swingStart 摆动起点价格
 * @param swingEnd 摆动终点价格
 * @param params 已解析的 Fib 参数（决定对数或线性档位公式）
 * @param projection 当前帧投影
 * @param style 图元样式；坐标文字按它的字号与字重度量文字块
 * @returns 锚点线段与选中态坐标文字；任一锚点不可投影时返回空数组
 */
function fibAnchorGeometry(
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  basePrice: number,
  swingStart: number,
  swingEnd: number,
  params: FibLevelsParams,
  projection: DrawingProjection,
  style: DrawingStyle,
): { segments: ShapeSegment[]; selectionTexts: ShapeText[] } {
  const points: Point[] = []
  for (const anchor of anchors) {
    if (anchor.type !== 'point') return { segments: [], selectionTexts: [] }
    const point = projectPoint(projection, anchor)
    if (!point) return { segments: [], selectionTexts: [] }
    points.push(point)
  }
  const segments: ShapeSegment[] = []
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!
    const b = points[index]!
    if (!isDegenerate(a, b)) {
      segments.push({ a, b, dashed: true, style: { stroke: DRAWING_GUIDE_COLOR } })
    }
  }
  // 0%/100% 档位价与档位线走同一个价格空间插值，竖线端点才能与档位线重合。
  const zeroY = projectPriceY(projection, fibLevelPrice(params, basePrice, swingStart, swingEnd, 0))
  const hundredY = projectPriceY(
    projection,
    fibLevelPrice(params, basePrice, swingStart, swingEnd, 1),
  )
  const showSelectionTexts = projection.selected === true || projection.preview === true
  const fontSize = style.fontSize ?? DEFAULT_DRAWING_FONT_SIZE
  const selectionTexts: ShapeText[] = []
  for (const [index, anchor] of anchors.entries()) {
    if (anchor.type !== 'point') continue
    const point = points[index]!
    if (zeroY !== null && hundredY !== null) {
      const top = { x: point.x, y: zeroY }
      const bottom = { x: point.x, y: hundredY }
      // 摆动振幅为零时 0% 与 100% 重合，没有可画的长度。
      if (!isDegenerate(top, bottom)) {
        segments.push({ a: top, b: bottom, style: { stroke: DRAWING_GUIDE_COLOR } })
      }
    }
    segments.push({
      a: { x: point.x - FIB_ANCHOR_LEAD_HALF_LENGTH, y: point.y },
      b: { x: point.x + FIB_ANCHOR_LEAD_HALF_LENGTH, y: point.y },
      dashed: true,
      style: { stroke: DRAWING_GUIDE_COLOR },
    })
    if (!showSelectionTexts) continue
    // 时间取帧快照解析后的数字时间；缺失时间不显示坐标读数。
    const timestamp = resolvedAnchorTime(anchor)
    if (timestamp === null) continue
    const lines = [
      projection.formatTime(timestamp),
      formatPriceText(anchor.price, projection.priceDecimals),
    ]
    const layout = resolveAnchorCoordinateLayout(
      point,
      measureTextBlock(projection.measureText, lines, fontSize, style),
      { plotWidth: projection.plotWidth, paneHeight: projection.paneHeight },
    )
    selectionTexts.push({
      value: lines.join(TEXT_LINE_SEPARATOR),
      point: layout.point,
      align: layout.align,
      baseline: layout.baseline,
      style: { textColor: DRAWING_GUIDE_COLOR },
    })
  }
  return { segments, selectionTexts }
}

type HorizontalFibKind = 'fib-retracement' | 'fib-extension' | 'fib-extension-trend'

/** 三种水平 Fib 仅在档位、锚点数量和价格基准上有差别。 */
class HorizontalFibType extends BaseDrawingType {
  readonly group = 'fibonacci'
  override readonly extendEditable = true
  /** 档位线之间的填充只是视觉装饰，不接收指针。 */
  override readonly fillHit = 'background'

  constructor(
    readonly kind: HorizontalFibKind,
    readonly label: string,
    private readonly codec: TypedParamsCodec<FibLevelsParams & { reverse?: boolean }>,
    private readonly count: 2 | 3,
  ) {
    super()
  }

  protected override paramsCodec() { return this.codec }

  override anchorSpec(): AnchorSpec { return pointAnchorSpec(this.count) }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ strokeColor: false, textColor: false })
  }

  /** Fib 档位标签按当前比例命名，比例可编辑后名称跟着变。 */
  override labelTargetSpecs(params: Readonly<Record<string, unknown>>) {
    const levels = params.levels as readonly DrawingLevel[] | undefined
    return (levels ?? this.paramsCodec().defaults().levels).map((entry, index) => ({
      id: fibLabelTarget(index),
      name: String(entry.ratio),
    }))
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, this.count)
    if (!anchors) return null
    const range = anchorXRange(projection, anchors, drawing.extend)
    if (!range) return null
    const [first, second, third] = anchors
    const params = drawing.params as FibLevelsParams & { reverse?: boolean }
    const reversed = this.kind === 'fib-retracement' && !params.reverse
    // 反转交换摆动两端，线性与对数口径共用同一套端点语义。
    const base = third?.price ?? (reversed ? second!.price : first!.price)
    const swingStart = reversed ? second!.price : first!.price
    const swingEnd = reversed ? first!.price : second!.price
    const { prices, ...geometry } = fibLevelGeometry(
      params,
      base,
      swingStart,
      swingEnd,
      range,
      projection,
    )
    const visuals = fibAnchorGeometry(
      anchors,
      base,
      swingStart,
      swingEnd,
      params,
      projection,
      drawing.style,
    )
    for (const anchor of anchors) prices.push(anchor.price)
    return {
      ...geometry,
      segments: [...geometry.segments, ...visuals.segments],
      ...(visuals.selectionTexts.length === 0 ? {} : { selectionTexts: visuals.selectionTexts }),
      priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    }
  }
  override presets(): readonly SettingsPreset[] {
    if (this.kind !== 'fib-retracement') return []
    return FIB_PRESETS.map((preset) => ({
      id: preset.id,
      label: preset.label,
      tab: DRAWING_SETTING_TAB.params,
      patch: presetPatch(preset),
    }))
  }

}

const EXTENSION_COLORS = { '2.618': DRAWING_LEVEL_COLORS.purple }
export const HORIZONTAL_FIB_TYPES = [
  new HorizontalFibType('fib-retracement', '斐波那契回撤', createFibRetracementCodec({
    kind: 'fib-retracement', defaults: fibLadder(RETRACEMENT_LADDER, CLASSIC_ENABLED), legacyNumbers: true,
  }), 2),
  new HorizontalFibType('fib-extension', '斐波那契扩展', createFibLevelsCodec({
    kind: 'fib-extension', defaults: fibLadder(EXTENSION_LADDER, EXTENSION_ENABLED, EXTENSION_COLORS),
  }), 2),
  new HorizontalFibType('fib-extension-trend', '趋势斐波那契扩展', createFibLevelsCodec({
    kind: 'fib-extension-trend', defaults: fibLadder(TREND_LADDER, TREND_LADDER, EXTENSION_COLORS),
  }), 3),
] as const
