/** 面积原语适配：严格轴对齐矩形降为矩形实例，其余轮廓与文字保持通用填充语义。 */

import { describe, expect, it } from 'vitest'
import { createMockCanvasContext } from '@/engine/__tests__/helpers/renderTestKit'
import type { Point } from '@/foundation/geometry/index.js'
import type {
  AreaPrimitive,
  DrawingStyle,
  PrimitiveTextAttachment,
} from '@/foundation/plugin/index.js'
import {
  createPrimitivePreparer,
  type GeometryPrimitive,
} from '@/rendering/primitives/preparation/index.js'
import type { PaintPrimitive } from '@/rendering/primitives/types.js'
import {
  createDefaultPrimitiveRendererSet,
  createDrawingPrimitiveBuilder,
} from '../impl/primitiveRendererSet.js'

const HANDLE_FILL = '#101010'
const STROKE = '#123456'
const FILL = '#2962ff80'
const STYLE: DrawingStyle = { stroke: STROKE, fill: FILL }
const builder = createDrawingPrimitiveBuilder(HANDLE_FILL)

/** 构造点；只用于收缩表格里的坐标描述。 */
function p(x: number, y: number): Point {
  return { x, y }
}

/** 按左上、右上、右下、左下构造矩形轮廓。 */
function rectPoints(left: number, top: number, right: number, bottom: number): Point[] {
  return [p(left, top), p(right, top), p(right, bottom), p(left, bottom)]
}

/** 构造面积图元；点序列复制后交给 builder，避免用例之间共享可变数组。 */
function area(
  points: readonly Point[],
  style: DrawingStyle = { stroke: '#2962ff' },
  text?: PrimitiveTextAttachment,
): AreaPrimitive {
  return {
    kind: 'area',
    points: [...points],
    closed: true,
    style,
    ...(text ? { text } : {}),
  }
}

/** 把不含文字的 builder 输出收窄为几何准备器入参；出现意外文字命令时直接让用例失败。 */
function geometryCommands(commands: readonly PaintPrimitive[]): GeometryPrimitive[] {
  return commands.map((command) => {
    if (command.kind === 'text') throw new Error('unexpected text command')
    return command
  })
}

const RECT_POINTS = rectPoints(20, 100, 800, 160)

const RECT_CASES: readonly {
  readonly name: string
  readonly primitive: AreaPrimitive
  readonly expected: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
    readonly color: string
  }
}[] = [
  {
    name: '显式填充色输出原生矩形且不附加透明、圆角或描边',
    primitive: area(RECT_POINTS, STYLE),
    expected: { x: 20, y: 100, width: 780, height: 60, color: FILL },
  },
  {
    name: '未指定填充色时继承描边色并保留小数坐标',
    primitive: area(rectPoints(12.5, 40.25, 318, 131), { stroke: '#ff5252' }),
    expected: { x: 12.5, y: 40.25, width: 305.5, height: 90.75, color: '#ff5252' },
  },
]

const MICRO = 0.0000000001

const FILL_CASES: readonly { readonly name: string; readonly points: readonly Point[] }[] = [
  { name: '非轴对齐菱形', points: [p(410, 90), p(800, 180), p(410, 270), p(20, 180)] },
  { name: '一般四边形', points: [p(20, 100), p(800, 100), p(760, 160), p(40, 160)] },
  { name: '三角形', points: [p(20, 100), p(800, 100), p(410, 160)] },
  { name: '带额外共线点的五边形', points: [RECT_POINTS[0]!, p(400, 100), ...RECT_POINTS.slice(1)] },
  { name: '含重复角点', points: [...RECT_POINTS.slice(0, 3), RECT_POINTS[1]!] },
  {
    name: '角点错序',
    points: [RECT_POINTS[0]!, RECT_POINTS[1]!, RECT_POINTS[3]!, RECT_POINTS[2]!],
  },
  { name: '零宽', points: [p(20, 100), p(20, 100), p(20, 160), p(20, 160)] },
  { name: '零高', points: [p(20, 100), p(800, 100), p(800, 100), p(20, 100)] },
  { name: '宽为负', points: [p(800, 100), p(20, 100), p(20, 160), p(800, 160)] },
  { name: '高为负', points: [p(20, 160), p(800, 160), p(800, 100), p(20, 100)] },
  {
    name: '上边有极微小斜率',
    points: [p(20, 100), p(800, 100 + MICRO), p(800, 160), p(20, 160)],
  },
  {
    name: '右边有极微小斜率',
    points: [p(20, 100), p(800, 100), p(800 + MICRO, 160), p(20, 160)],
  },
  {
    name: '下边有极微小斜率',
    points: [p(20, 100), p(800, 100), p(800, 160 + MICRO), p(20, 160)],
  },
  {
    name: '左边有极微小斜率',
    points: [p(20, 100), p(800, 100), p(800, 160), p(20 + MICRO, 160)],
  },
]

describe('area primitive rectangle adaptation', () => {
  it.each(RECT_CASES)('$name', ({ primitive, expected }) => {
    expect(builder.area(primitive)).toEqual([{ kind: 'rect', ...expected }])
  })

  it('带文字时先输出矩形再原样布局文字', () => {
    const style: DrawingStyle = { stroke: STROKE, fill: FILL, textColor: '#f5f5f5', fontSize: 11 }
    const label: PrimitiveTextAttachment = { text: 'FVG' }
    const [rect, text] = builder.area(area(RECT_POINTS, style, label))
    const fallbackPoints = [RECT_POINTS[0]!, RECT_POINTS[2]!, RECT_POINTS[1]!, RECT_POINTS[3]!]
    const [, fallbackText] = builder.area(area(fallbackPoints, style, label))

    expect(rect).toEqual({ kind: 'rect', x: 20, y: 100, width: 780, height: 60, color: FILL })
    expect(text).toEqual(fallbackText)
    expect(text).toMatchObject({
      kind: 'text',
      text: 'FVG',
      x: 410,
      align: 'center',
      baseline: 'top',
      font: '11px sans-serif',
      color: '#f5f5f5',
    })
    if (text?.kind !== 'text') throw new Error('text command missing')
    expect(text.y).toBeCloseTo(130 - (11 * 1.2) / 2)
  })

  it.each(FILL_CASES)('$name 仍输出原填充轮廓', ({ points }) => {
    const primitive = area(points, STYLE)

    expect(builder.area(primitive)).toEqual([
      { kind: 'fill', paths: [primitive.points], color: FILL },
    ])
  })

  it('Canvas 渲染器通过 fillRect 绘制矩形且不产生路径填充或描边', () => {
    const ctx = createMockCanvasContext()
    const renderers = createDefaultPrimitiveRendererSet({ handleFill: HANDLE_FILL })

    renderers.area(ctx, area(RECT_POINTS, STYLE), 1)

    expect(ctx.fillRect).toHaveBeenCalledExactlyOnceWith(20, 100, 780, 60)
    expect(ctx.fillStyle).toBe(FILL)
    expect(ctx.fill).not.toHaveBeenCalled()
    expect(ctx.roundRect).not.toHaveBeenCalled()
    expect(ctx.stroke).not.toHaveBeenCalled()
    expect(ctx.globalAlpha).toBe(1)
  })

  it('GPU 准备器把相邻矩形面积合并为一次实例绘制且不三角化', () => {
    const prepare = createPrimitivePreparer(() => [1, 0, 0, 0.5])
    const commands = geometryCommands([
      ...builder.area(area(RECT_POINTS, STYLE)),
      ...builder.area(area(rectPoints(20, 180, 800, 220), STYLE)),
    ])

    const batch = prepare.prepare(commands, 800, 300, 1)

    expect(commands.map((command) => command.kind)).toEqual(['rect', 'rect'])
    expect(batch.draws).toEqual([{ kind: 'instances', first: 0, count: 2 }])
    expect(batch.instances).toHaveLength(32)
    expect(Array.from(batch.instances.slice(0, 16))).toEqual([
      410, 130, 390, 30, 0, 0, 0, 0,
      1, 0, 0, 0.5, 1, 0, 0, 0.5,
    ])
    expect(batch.vertices).toHaveLength(0)
    expect(batch.geometryBuilds).toBe(0)
  })
})
