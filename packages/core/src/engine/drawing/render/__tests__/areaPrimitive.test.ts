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
const builder = createDrawingPrimitiveBuilder(HANDLE_FILL)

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

/** 矩形夹具：左上、右上、右下、左下。 */
const RECT_POINTS: readonly Point[] = [
  { x: 20, y: 100 },
  { x: 800, y: 100 },
  { x: 800, y: 160 },
  { x: 20, y: 160 },
]

/** 把不含文字的 builder 输出收窄为几何准备器入参；出现意外文字命令时直接让用例失败。 */
function geometryCommands(commands: readonly PaintPrimitive[]): GeometryPrimitive[] {
  const result: GeometryPrimitive[] = []
  for (const command of commands) {
    if (command.kind === 'text') throw new Error('unexpected text command')
    result.push(command)
  }
  return result
}

type RectCase = {
  readonly name: string
  readonly points: readonly Point[]
  readonly style: DrawingStyle
  readonly expected: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
    readonly color: string
  }
}

const RECT_CASES: readonly RectCase[] = [
  {
    name: '显式填充色输出原生矩形且不附加透明、圆角或描边',
    points: RECT_POINTS,
    style: { stroke: '#123456', fill: '#2962ff80' },
    expected: { x: 20, y: 100, width: 780, height: 60, color: '#2962ff80' },
  },
  {
    name: '未指定填充色时继承描边色并保留小数坐标',
    points: [
      { x: 12.5, y: 40.25 },
      { x: 318, y: 40.25 },
      { x: 318, y: 131 },
      { x: 12.5, y: 131 },
    ],
    style: { stroke: '#ff5252' },
    expected: { x: 12.5, y: 40.25, width: 305.5, height: 90.75, color: '#ff5252' },
  },
]

type FillCase = {
  readonly name: string
  readonly points: readonly Point[]
}

const FILL_CASES: readonly FillCase[] = [
  {
    name: '非轴对齐菱形',
    points: [
      { x: 410, y: 90 },
      { x: 800, y: 180 },
      { x: 410, y: 270 },
      { x: 20, y: 180 },
    ],
  },
  {
    name: '一般四边形',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 760, y: 160 },
      { x: 40, y: 160 },
    ],
  },
  {
    name: '三角形',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 410, y: 160 },
    ],
  },
  {
    name: '带额外共线点的五边形',
    points: [
      RECT_POINTS[0]!,
      { x: 400, y: 100 },
      RECT_POINTS[1]!,
      RECT_POINTS[2]!,
      RECT_POINTS[3]!,
    ],
  },
  {
    name: '含重复角点',
    points: [
      RECT_POINTS[0]!,
      RECT_POINTS[1]!,
      RECT_POINTS[2]!,
      { x: 800, y: 100 },
    ],
  },
  {
    name: '角点错序',
    points: [
      RECT_POINTS[0]!,
      RECT_POINTS[1]!,
      RECT_POINTS[3]!,
      RECT_POINTS[2]!,
    ],
  },
  {
    name: '零宽',
    points: [
      { x: 20, y: 100 },
      { x: 20, y: 100 },
      { x: 20, y: 160 },
      { x: 20, y: 160 },
    ],
  },
  {
    name: '零高',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800, y: 100 },
      { x: 20, y: 100 },
    ],
  },
  {
    name: '宽为负',
    points: [
      { x: 800, y: 100 },
      { x: 20, y: 100 },
      { x: 20, y: 160 },
      { x: 800, y: 160 },
    ],
  },
  {
    name: '高为负',
    points: [
      { x: 20, y: 160 },
      { x: 800, y: 160 },
      { x: 800, y: 100 },
      { x: 20, y: 100 },
    ],
  },
  {
    name: '上边有极微小斜率',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100.0000000001 },
      { x: 800, y: 160 },
      { x: 20, y: 160 },
    ],
  },
  {
    name: '右边有极微小斜率',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800.0000000001, y: 160 },
      { x: 20, y: 160 },
    ],
  },
  {
    name: '下边有极微小斜率',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800, y: 160.0000000001 },
      { x: 20, y: 160 },
    ],
  },
  {
    name: '左边有极微小斜率',
    points: [
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800, y: 160 },
      { x: 20.0000000001, y: 160 },
    ],
  },
]

describe('area primitive rectangle adaptation', () => {
  it.each(RECT_CASES)('$name', ({ points, style, expected }) => {
    const commands = builder.area(area(points, style))

    expect(commands).toEqual([{ kind: 'rect', ...expected }])
  })

  it('带文字时先输出矩形再原样布局文字', () => {
    const style: DrawingStyle = {
      stroke: '#123456',
      fill: '#2962ff80',
      textColor: '#f5f5f5',
      fontSize: 11,
    }
    const label: PrimitiveTextAttachment = { text: 'FVG' }
    const rectCommands = builder.area(area(RECT_POINTS, style, label))
    const fillCommands = builder.area(
      area(
        [
          { x: 20, y: 100 },
          { x: 800, y: 160 },
          { x: 800, y: 100 },
          { x: 20, y: 160 },
        ],
        style,
        label,
      ),
    )

    expect(rectCommands.map((command) => command.kind)).toEqual(['rect', 'text'])
    expect(rectCommands[0]).toEqual({
      kind: 'rect',
      x: 20,
      y: 100,
      width: 780,
      height: 60,
      color: '#2962ff80',
    })
    expect(rectCommands[1]).toEqual(fillCommands[1])
    const textCommand = rectCommands[1]
    if (textCommand?.kind !== 'text') throw new Error('text command missing')
    expect(textCommand).toMatchObject({
      text: 'FVG',
      x: 410,
      align: 'center',
      baseline: 'top',
      font: '11px sans-serif',
      color: '#f5f5f5',
    })
    expect(textCommand.y).toBeCloseTo(130 - (11 * 1.2) / 2)
  })

  it.each(FILL_CASES)('$name 仍输出原填充轮廓', ({ points }) => {
    const style: DrawingStyle = { stroke: '#123456', fill: '#2962ff80' }
    const primitive = area(points, style)

    expect(builder.area(primitive)).toEqual([
      { kind: 'fill', paths: [primitive.points], color: '#2962ff80' },
    ])
  })

  it('Canvas 自定义渲染器通过 fillRect 绘制矩形且不产生路径填充或描边', () => {
    const ctx = createMockCanvasContext()
    const renderers = createDefaultPrimitiveRendererSet({ handleFill: HANDLE_FILL })

    renderers.area(ctx, area(RECT_POINTS, { stroke: '#123456', fill: '#2962ff80' }), 1)

    expect(ctx.fillRect).toHaveBeenCalledExactlyOnceWith(20, 100, 780, 60)
    expect(ctx.fillStyle).toBe('#2962ff80')
    expect(ctx.fill).not.toHaveBeenCalled()
    expect(ctx.roundRect).not.toHaveBeenCalled()
    expect(ctx.stroke).not.toHaveBeenCalled()
    expect(ctx.globalAlpha).toBe(1)
  })

  it('GPU 准备阶段把相邻矩形面积合并为一次实例绘制且不三角化', () => {
    const prepare = createPrimitivePreparer(() => [1, 0, 0, 0.5])
    const style: DrawingStyle = { stroke: '#123456', fill: '#2962ff80' }
    const commands = geometryCommands([
      ...builder.area(area(RECT_POINTS, style)),
      ...builder.area(
        area(
          [
            { x: 20, y: 180 },
            { x: 800, y: 180 },
            { x: 800, y: 220 },
            { x: 20, y: 220 },
          ],
          style,
        ),
      ),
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
