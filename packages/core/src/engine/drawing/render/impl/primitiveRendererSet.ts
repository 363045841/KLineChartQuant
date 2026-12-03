/** drawing 投影到公共屏幕原语；不持有 Canvas 状态或后端资源。 */
import { type Point, pointInRect } from '@/foundation/geometry/index.js'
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
import { resolveAreaLabelLayout, resolveLineLabelLayout } from '../../geometry/impl/labelLayout.js'
import { extendLineToViewport } from '../../geometry/impl/lineClipping.js'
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
  const width = style.strokeWidth ?? 1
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
  const size = style.fontSize ?? 12,
    lineHeight = size * 1.2,
    height = lines.length * lineHeight
  const top = baseline === 'top' ? 0 : baseline === 'middle' ? -height / 2 : -height
  return lines.map((value, index) => {
    const offset = top + index * lineHeight
    return {
      kind: 'text',
      text: value,
      x,
      y: rotation === undefined ? y + offset : y,
      font: `${size}px sans-serif`,
      color: inheritedTextColor(style),
      align,
      baseline: 'top',
      rotation,
      offsetY: rotation === undefined ? undefined : offset,
    }
  })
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
    align?: CanvasTextAlign
    baseline?: CanvasTextBaseline
  },
  style: DrawingStyle,
): PaintPrimitive[] {
  const layout = resolveLineLabelLayout(a, b, attachment.position)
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

/** 以尖端为中心产生开放箭头翼。 */
function wing(point: Point, angle: number, length: number, style: DrawingStyle): PaintPrimitive {
  return {
    kind: 'stroke',
    width: style.strokeWidth ?? 1,
    color: style.stroke,
    paths: [
      [
        {
          x: point.x - length * Math.cos(angle - ARROW_HEAD_ANGLE),
          y: point.y - length * Math.sin(angle - ARROW_HEAD_ANGLE),
        },
        point,
        {
          x: point.x - length * Math.cos(angle + ARROW_HEAD_ANGLE),
          y: point.y - length * Math.sin(angle + ARROW_HEAD_ANGLE),
        },
      ],
    ],
  }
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
      const style = primitive.style.strokeStyle
      const length = Math.max(8, (primitive.style.strokeWidth ?? 1) * 3)
      const { angle } = arrowHead(clipped.a, clipped.b, length)
      if (style === 'arrow_left' || style === 'arrow_both')
        commands.push(wing(clipped.a, angle + Math.PI, length, primitive.style))
      if (style === 'arrow_right' || style === 'arrow_both')
        commands.push(wing(clipped.b, angle, length, primitive.style))
      if (primitive.showEndpoints !== false)
        for (const point of [primitive.a, primitive.b]) {
          if (pointInRect(point, clip))
            commands.push(...anchor(point, primitive.style, dpr, handleFill))
        }
      return commands
    },
    area(primitive: Parameters<PrimitiveRendererSet['area']>[1]): PaintPrimitive[] {
      if (primitive.points.length === 0) return []
      const commands: PaintPrimitive[] = [
        {
          kind: 'fill',
          paths: [primitive.points],
          color: inheritedFill(primitive.style),
          opacity: primitive.style.fillOpacity ?? 1,
        },
      ]
      if (primitive.text) {
        commands.push(...areaText(primitive.points, primitive.text, primitive.style))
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
          width: primitive.style.strokeWidth ?? 1,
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
      const head = arrowHead(
        primitive.start,
        primitive.end,
        primitive.headLength ?? ARROW_HEAD_LENGTH,
        primitive.headAngle ?? ARROW_HEAD_ANGLE,
      )
      const commands: PaintPrimitive[] = [
        line(primitive.start, primitive.end, primitive.style, dpr),
        {
          kind: 'fill',
          paths: [[primitive.end, head.left, head.right]],
          color: inheritedFill(primitive.style),
        },
      ]
      if (primitive.text)
        commands.push(...lineText(primitive.start, primitive.end, primitive.text, primitive.style))
      return commands
    },
  }
}
