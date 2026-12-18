// 绘图文字摆放模块：所有图元文字的锚点、对齐与偏移在此决定，绘制与命中共享同一约定。
// - 线段/箭头标签：语义位置 + 上侧法线偏移，避免压在线上阻塞交互；
// - 填充区域标签：按包围盒水平内缩；
// - 独立标签与 Box 文字：锚点 + 可选像素级垂直偏移（offsetY，正数向上）；
// - 斐波那契层级文字：贴着水平线左端上方；
// - 锚点坐标文字：贴锚点右下，贴边时翻向，避开左端上方的档位读数；
// - 文字块尺寸：形状层没有字体度量，按字号与行数估算，绘制、命中与摆放共用同一份。

import type { DrawingText } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import type { DrawingLabelPosition, DrawingLabelSide } from '@/foundation/plugin/index.js'

/** 线段标签沿上侧法线偏移的距离（px）。绘制文字与命中热点共用此值。 */
export const LINE_LABEL_NORMAL_OFFSET = 6

/** 线段/箭头标签的绘制基线：锚点即文本块底边，文字整体落在锚点外侧。 */
export const LINE_LABEL_BASELINE = 'bottom' as const

export function lineLabelBaseline(side?: DrawingLabelSide): 'bottom' | 'top' {
  return side === 'below' ? 'top' : LINE_LABEL_BASELINE
}

/** 斐波那契层级文字与水平线左端的垂直间距（px）。 */
export const FIB_LABEL_GAP = 4

/** 线段标签锚点布局：偏移后的锚点、可读旋转角与端点对齐方式。 */
export function resolveLineLabelLayout(
  start: { x: number; y: number },
  end: { x: number; y: number },
  position: DrawingLabelPosition | undefined,
  side: DrawingLabelSide = 'above',
): { x: number; y: number; rotation: number; align: CanvasTextAlign } {
  const ratio = position === 'start' ? 0 : position === 'end' ? 1 : 0.5
  const x = start.x + (end.x - start.x) * ratio
  const y = start.y + (end.y - start.y) * ratio
  let rotation = Math.atan2(end.y - start.y, end.x - start.x)
  if (rotation > Math.PI / 2) rotation -= Math.PI
  if (rotation <= -Math.PI / 2) rotation += Math.PI

  const align = position === 'start' ? 'left' : position === 'end' ? 'right' : 'center'

  const normal = side === 'above' ? LINE_LABEL_NORMAL_OFFSET : -LINE_LABEL_NORMAL_OFFSET
  return {
    x: x + Math.sin(rotation) * normal,
    y: y - Math.cos(rotation) * normal,
    rotation,
    align,
  }
}

/** 填充区域标签按包围盒水平对齐，绘制和热点使用同一个锚点。 */
export function resolveAreaLabelLayout(
  left: number,
  right: number,
  position: DrawingLabelPosition | undefined,
): { x: number; align: CanvasTextAlign } {
  const inset = Math.min(6, (right - left) / 2)
  if (position === 'start') return { x: left + inset, align: 'left' }
  if (position === 'end') return { x: right - inset, align: 'right' }
  return { x: (left + right) / 2, align: 'center' }
}

/** 独立标签：锚点加垂直偏移（正数向上），对齐与基线沿用文字模型。 */
export function resolvePointLabelLayout(
  anchor: Point,
  text: Pick<DrawingText, 'align' | 'verticalAlign' | 'offsetY'>,
): { point: Point; align: DrawingText['align']; baseline: DrawingText['verticalAlign'] } {
  return {
    point: { x: anchor.x, y: anchor.y - (text.offsetY ?? 0) },
    align: text.align,
    baseline: text.verticalAlign,
  }
}

/** 框内文字：水平按左右边界、垂直按上下边界定位，再叠加统一垂直偏移。 */
export function resolveRectLabelLayout(
  topLeft: Point,
  topRight: Point,
  bottomLeft: Point,
  text: Pick<DrawingText, 'align' | 'verticalAlign' | 'offsetY'>,
): { point: Point; align: DrawingText['align']; baseline: DrawingText['verticalAlign'] } {
  const x =
    text.align === 'left'
      ? topLeft.x
      : text.align === 'right'
        ? topRight.x
        : (topLeft.x + topRight.x) / 2
  const y =
    text.verticalAlign === 'top'
      ? topLeft.y
      : text.verticalAlign === 'bottom'
        ? bottomLeft.y
        : (topLeft.y + bottomLeft.y) / 2
  return {
    point: { x, y: y - (text.offsetY ?? 0) },
    align: text.align,
    baseline: text.verticalAlign,
  }
}

/** 斐波那契层级文字：贴左端或右端，向上留固定间距，文字整体落在水平线外。 */
export function resolveFibLabelLayout(
  left: number,
  right: number,
  y: number,
  side: 'left' | 'right',
): { point: Point; baseline: 'bottom'; align: 'left' | 'right' } {
  return {
    point: { x: side === 'right' ? right : left, y: y - FIB_LABEL_GAP },
    baseline: 'bottom',
    align: side,
  }
}

/** 锚点坐标文字与锚点之间的默认间距（px）。 */
export const ANCHOR_COORDINATE_GAP = 8

/** 文字块的估算尺寸（px）；形状层没有字体度量，由调用方按字号与行数给出。 */
export interface TextBlockSize {
  readonly width: number
  readonly height: number
}

/** 坐标文字可用的绘图区尺寸（px），与 DrawingProjection 的 plotWidth / paneHeight 同源。 */
export interface CoordinateLayoutBounds {
  readonly plotWidth: number
  readonly paneHeight: number
}

/** 锚点坐标文字的摆放结果；与斐波那契层级文字同形，只是多了水平对齐。 */
export interface AnchorCoordinateLayout {
  readonly point: Point
  readonly align: 'left' | 'right'
  readonly baseline: 'top' | 'bottom'
}

/**
 * 锚点坐标文字摆放：优先贴锚点右下。
 *
 * 右下而不是右上，是为了避开斐波那契档位读数所在的左端上方；
 * 右侧或下侧空间不足时翻到锚点的另一侧，文字仍比绘图区宽时把左边缘压到 0，
 * 超出绘图区的部分由渲染侧裁剪。
 *
 * @param anchor 锚点的屏幕坐标
 * @param size 文字块尺寸，由形状层按字号与行数给出
 * @param bounds 当前绘图区尺寸
 * @returns 文字锚点、水平对齐与基线
 */
export function resolveAnchorCoordinateLayout(
  anchor: Point,
  size: TextBlockSize,
  bounds: CoordinateLayoutBounds,
): AnchorCoordinateLayout {
  const right = anchor.x + ANCHOR_COORDINATE_GAP
  const rightFits = right + size.width <= bounds.plotWidth
  const below = anchor.y + ANCHOR_COORDINATE_GAP
  const belowFits = below + size.height <= bounds.paneHeight
  return {
    point: {
      // 右侧放不下时翻到锚点左侧；文字仍超宽时贴住左边界，保证起始日期可见。
      x: rightFits ? right : Math.max(anchor.x - ANCHOR_COORDINATE_GAP, size.width),
      // 下侧放不下时翻到锚点上方，基线随之外移。
      y: belowFits ? below : Math.max(anchor.y - ANCHOR_COORDINATE_GAP, size.height),
    },
    align: rightFits ? 'left' : 'right',
    baseline: belowFits ? 'top' : 'bottom',
  }
}

// ---- 文字块度量 ----

/** 行高相对字号的倍数；绘制行距与文字块高度共用。 */
export const TEXT_LINE_HEIGHT_RATIO = 1.2

/** 纯估算的单行文字宽度：中日韩字符按一个字号宽，其余按 0.65 个字号宽。 */
function estimateTextLineWidth(line: string, fontSize: number): number {
  return [...line].reduce((sum, char) => sum + fontSize * (char.charCodeAt(0) > 255 ? 1 : 0.65), 0)
}

/**
 * 文字块高度：行数与字号决定，绘制与命中不再各写一份行距。
 *
 * @param lineCount 行数
 * @param fontSize 字号（px）
 * @returns 文字块高度（px）
 */
export function textBlockHeight(lineCount: number, fontSize: number): number {
  return lineCount * fontSize * TEXT_LINE_HEIGHT_RATIO
}

/**
 * 文字块的纯估算尺寸。
 *
 * 形状层拿不到字体度量（Canvas 属于渲染层），需要文字尺寸的摆放与命中统一用这份估算；
 * 命中侧有 Canvas 时只用它兜底宽度，高度仍然走 textBlockHeight。
 *
 * @param lines 按行拆分的文字
 * @param fontSize 字号（px）
 * @returns 文字块宽度（最长行）与高度
 */
export function estimateTextBlock(lines: readonly string[], fontSize: number): TextBlockSize {
  const widths = lines.map((line) => estimateTextLineWidth(line, fontSize))
  return {
    width: widths.length === 0 ? 0 : Math.max(...widths),
    height: textBlockHeight(lines.length, fontSize),
  }
}
