/** drawing 投影到公共屏幕原语；不持有 Canvas 状态或后端资源。 */
import { type Point, pointInRect } from '@/foundation/geometry/index.js'
import {
  DEFAULT_DRAWING_FONT_SIZE,
  DEFAULT_DRAWING_STROKE_WIDTH,
} from '@/foundation/tokens/index.js'
import {
  type DrawingStyle,
  POINT_ROLE,
  type PrimitiveTextAttachment,
} from '@/foundation/plugin/index.js'
import { paintCanvasPrimitives } from '@/rendering/primitives/impl/canvas.js'
import type { PaintPrimitive, PrimitiveSink } from '@/rendering/primitives/types.js'
import {
  ARROW_HEAD_ANGLE,
  ARROW_HEAD_LENGTH,
  arrowHead,
} from '../../geometry/impl/arrowGeometry.js'
import {
  TEXT_LINE_HEIGHT_RATIO,
  resolveAreaLabelLayout,
  resolveLineLabelLayout,
} from '../../geometry/impl/labelLayout.js'
import { extendLineToViewport } from '../../geometry/impl/lineClipping.js'
import { drawingTextFont } from '../../geometry/impl/textMeasure.js'
import type { PrimitiveRendererSet } from '../types.js'

/** 填充色是显式覆盖；未设置时跟随主描边色。 */
function inheritedFill(style: DrawingStyle): string {
  return style.fill ?? style.stroke
}

/** 文字色是显式覆盖；未设置时跟随主描边色。 */
function inheritedTextColor(style: DrawingStyle): string {
  return style.textColor ?? style.stroke
}

/** 图元线型换算为 canvas 虚线；描边原语共用同一份。 */
function strokeDash(style: DrawingStyle): number[] {
  return style.strokeStyle === 'dashed' ? [6, 4] : style.strokeStyle === 'dotted' ? [2, 3] : []
}

/** 图元线型只作用于线身，锚点和箭头翼保持实线。 */
function line(a: Point, b: Point, style: DrawingStyle, dpr: number): PaintPrimitive {
  const width = style.strokeWidth ?? DEFAULT_DRAWING_STROKE_WIDTH
  const align = width <= 1 ? 0.5 / dpr : 0
  return {
    kind: 'stroke',
    paths: [
      [
        { x: a.x + align, y: a.y + align },
        { x: b.x + align, y: b.y + align },
      ],
    ],
    color: style.stroke,
    width,
    dash: strokeDash(style),
  }
}

/**
 * 锚点的填充与描边作为同一实例提交，多个选中对象共享基础形状批次。
 * 填充色由调用方按当前主题注入，手柄看起来是在线上挖了个洞，不随明暗模式失真。
 */
function anchor(
  point: Point,
  style: DrawingStyle,
  dpr: number,
  fill: string,
  handle = false,
): PaintPrimitive[] {
  const radius = Math.max(style.pointRadius ?? 4, 1 / dpr)
  const paint = {
    color: fill,
    strokeColor: style.stroke,
    strokeWidth: 1,
  }
  return [
    handle
      ? {
          kind: 'rect',
          x: point.x - radius,
          y: point.y - radius,
          width: radius * 2,
          height: radius * 2,
          radius: Math.min(2, radius),
          ...paint,
        }
      : { kind: 'circle', x: point.x, y: point.y, radius, ...paint },
  ]
}

/** 按文档的字面量换行码排多行文字，保留已有块基线语义。 */
function text(
  value: string,
  x: number,
  y: number,
  style: DrawingStyle,
  align: CanvasTextAlign,
  baseline: CanvasTextBaseline,
  rotation?: number,
): PaintPrimitive[] {
  const lines = value.split('\\n')
  // 字号、行距与字体串来自唯一来源：布局度量、命中框与绘制共用同一份。
  const size = style.fontSize ?? DEFAULT_DRAWING_FONT_SIZE,
    lineHeight = size * TEXT_LINE_HEIGHT_RATIO,
    height = lines.length * lineHeight
  const top = baseline === 'top' ? 0 : baseline === 'middle' ? -height / 2 : -height
  const font = drawingTextFont(size, style)
  return lines.map((value, index) => {
    const offset = top + index * lineHeight
    return {
      kind: 'text',
      text: value,
      x,
      y: rotation === undefined ? y + offset : y,
      font,
      color: inheritedTextColor(style),
      align,
      baseline: 'top',
      rotation,
      offsetY: rotation === undefined ? undefined : offset,
    }
  })
}

/** 面积填充的轴对齐矩形几何。 */
interface AreaRectangle {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * 识别按左上、右上、右下、左下排列的严格轴对齐矩形。
 * 四角坐标必须精确闭合且宽高为正；不满足布局或尺寸退化时返回 null，保留通用填充路径。
 * @param points 面积轮廓的屏幕点序列
 * @returns 可直接输出为矩形原语的几何；非矩形轮廓返回 null
 */
function areaRectangle(points: readonly Point[]): AreaRectangle | null {
  if (points.length !== 4) return null
  const [topLeft, topRight, bottomRight, bottomLeft] = points
  if (!topLeft || !topRight || !bottomRight || !bottomLeft) return null
  if (
    topLeft.y !== topRight.y ||
    topRight.x !== bottomRight.x ||
    bottomRight.y !== bottomLeft.y ||
    bottomLeft.x !== topLeft.x
  )
    return null
  const width = topRight.x - topLeft.x
  const height = bottomLeft.y - topLeft.y
  if (!(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)) return null
  return { x: topLeft.x, y: topLeft.y, width, height }
}

/** 区域与闭合路径共用文字布局：横向按包围盒 + 标签位置，纵向居中。 */
function areaText(
  points: readonly Point[],
  attachment: PrimitiveTextAttachment,
  style: DrawingStyle,
): PaintPrimitive[] {
  if (points.length === 0) return []
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const layout = resolveAreaLabelLayout(Math.min(...xs), Math.max(...xs), attachment.position)
  return text(
    attachment.text,
    layout.x,
    (Math.min(...ys) + Math.max(...ys)) / 2,
    style,
    attachment.align ?? layout.align,
    attachment.baseline ?? 'middle',
  )
}

/** 沿原始锚点定位标签，裁剪或延伸不改变标签的语义位置。 */
function lineText(
  a: Point,
  b: Point,
  attachment: {
    text: string
    position?: 'start' | 'center' | 'end'
    side?: 'above' | 'below'
    align?: CanvasTextAlign
    baseline?: CanvasTextBaseline
  },
  style: DrawingStyle,
): PaintPrimitive[] {
  const layout = resolveLineLabelLayout(a, b, attachment.position, attachment.side)
  return text(
    attachment.text,
    layout.x,
    layout.y,
    style,
    attachment.align ?? layout.align,
    attachment.baseline ?? 'middle',
    layout.rotation,
  )
}

/** 箭头头部的唯一绘制实现；线与箭头原语共用。 */
function arrowCommands(
  start: Point,
  end: Point,
  style: DrawingStyle,
  length = Math.max(8, (style.strokeWidth ?? DEFAULT_DRAWING_STROKE_WIDTH) * 3),
  angle = ARROW_HEAD_ANGLE,
): PaintPrimitive[] {
  const head = arrowHead(start, end, length, angle)
  return [
    {
      kind: 'fill',
      paths: [[end, head.left, head.right]],
      color: inheritedFill(style),
    },
  ]
}

/** 默认渲染器选项。 */
export interface PrimitiveRendererOptions {
  /** 手柄填充色：取当前主题的图表背景，让手柄看起来是在线上挖了个洞。 */
  readonly handleFill: string
  /** 原语提交器；缺省走 Canvas 2D 后端。 */
  readonly submit?: PrimitiveSink
}

/** 创建纯投影适配器；提交器决定使用三后端中的哪一个。 */
export function createDefaultPrimitiveRendererSet(
  options: PrimitiveRendererOptions,
): PrimitiveRendererSet {
  const { handleFill, submit = paintCanvasPrimitives } = options
  const builder = createDrawingPrimitiveBuilder(handleFill)
  return {
    point: (ctx, primitive, dpr) => submit(ctx, builder.point(primitive, dpr), dpr),
    line: (ctx, primitive, clip, dpr) => submit(ctx, builder.line(primitive, clip, dpr), dpr),
    area: (ctx, primitive, dpr) => submit(ctx, builder.area(primitive), dpr),
    polyline: (ctx, primitive, dpr) => submit(ctx, builder.polyline(primitive), dpr),
    text: (ctx, primitive, dpr) => submit(ctx, builder.text(primitive), dpr),
    arrow: (ctx, primitive, dpr) => submit(ctx, builder.arrow(primitive, dpr), dpr),
  }
}

/** 只把 drawing 投影转换成公共原语，不持有或操作任何绘制表面。 */
export function createDrawingPrimitiveBuilder(handleFill: string) {
  return {
    point(primitive: Parameters<PrimitiveRendererSet['point']>[1], dpr: number): PaintPrimitive[] {
      const commands = anchor(
        primitive.point,
        primitive.style,
        dpr,
        handleFill,
        primitive.role === POINT_ROLE['translate-handle'],
      )
      if (primitive.text && primitive.role !== POINT_ROLE['translate-handle'])
        commands.push(
          ...text(
            primitive.text.text,
            primitive.point.x,
            primitive.point.y,
            primitive.style,
            primitive.text.align ?? 'center',
            primitive.text.baseline ?? 'middle',
          ),
        )
      return commands
    },
    line(
      primitive: Parameters<PrimitiveRendererSet['line']>[1],
      clip: Parameters<PrimitiveRendererSet['line']>[2],
      dpr: number,
    ): PaintPrimitive[] {
      const clipped = extendLineToViewport(primitive, clip)
      if (!clipped) return []
      const commands = [line(clipped.a, clipped.b, primitive.style, dpr)]
      if (primitive.text)
        commands.push(...lineText(primitive.a, primitive.b, primitive.text, primitive.style))
      const arrow = primitive.style.arrow
      if (arrow === 'start' || arrow === 'both')
        commands.push(...arrowCommands(clipped.b, clipped.a, primitive.style))
      if (arrow === 'end' || arrow === 'both')
        commands.push(...arrowCommands(clipped.a, clipped.b, primitive.style))
      if (primitive.showEndpoints !== false)
        for (const point of [primitive.a, primitive.b]) {
          if (pointInRect(point, clip))
            commands.push(...anchor(point, primitive.style, dpr, handleFill))
        }
      return commands
    },
    area(primitive: Parameters<PrimitiveRendererSet['area']>[1]): PaintPrimitive[] {
      const points = primitive.points
      if (points.length === 0) return []
      const color = inheritedFill(primitive.style)
      const rectangle = areaRectangle(points)
      // 轴对齐矩形直接走形状实例，避开通用填充的几何缓存、哈希与三角化；一般轮廓仍走填充路径。
      const commands: PaintPrimitive[] = [
        rectangle
          ? {
              kind: 'rect',
              x: rectangle.x,
              y: rectangle.y,
              width: rectangle.width,
              height: rectangle.height,
              color,
            }
          : { kind: 'fill', paths: [points], color },
      ]
      if (primitive.text) {
        commands.push(...areaText(points, primitive.text, primitive.style))
      }
      return commands
    },
    text(primitive: Parameters<PrimitiveRendererSet['text']>[1]): PaintPrimitive[] {
      return text(
        primitive.text,
        primitive.point.x,
        primitive.point.y,
        primitive.style,
        primitive.align ?? 'left',
        primitive.baseline ?? 'bottom',
      )
    },
    polyline(primitive: Parameters<PrimitiveRendererSet['polyline']>[1]): PaintPrimitive[] {
      if (primitive.points.length < 2) return []
      const commands: PaintPrimitive[] = [
        {
          kind: 'stroke',
          paths: [primitive.points],
          closed: primitive.closed,
          color: primitive.style.stroke,
          width: primitive.style.strokeWidth ?? DEFAULT_DRAWING_STROKE_WIDTH,
          dash: strokeDash(primitive.style),
          cap: 'round',
          join: 'round',
        },
      ]
      if (primitive.text) {
        commands.push(...areaText(primitive.points, primitive.text, primitive.style))
      }
      return commands
    },
    arrow(primitive: Parameters<PrimitiveRendererSet['arrow']>[1], dpr: number): PaintPrimitive[] {
      const commands: PaintPrimitive[] = [
        line(primitive.start, primitive.end, primitive.style, dpr),
        ...arrowCommands(
          primitive.start,
          primitive.end,
          primitive.style,
          primitive.headLength ?? ARROW_HEAD_LENGTH,
          primitive.headAngle ?? ARROW_HEAD_ANGLE,
        ),
      ]
      if (primitive.text)
        commands.push(...lineText(primitive.start, primitive.end, primitive.text, primitive.style))
      return commands
    },
  }
}
