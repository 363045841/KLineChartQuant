/** 线型与箭头是正交字段：线型控制 dash，arrow 控制箭头，统一由原语 builder 产出。 */

import { describe, expect, it } from 'vitest'
import { DEFAULT_DRAWING_STROKE } from '@/foundation/tokens/index.js'
import { createDrawingPrimitiveBuilder } from '../impl/primitiveRendererSet.js'

const builder = createDrawingPrimitiveBuilder('#101010')

/** 取一条线的 paint 指令。 */
function commands(style: Record<string, unknown>) {
  return builder.line(
    {
      kind: 'line',
      a: { x: 20, y: 20 },
      b: { x: 80, y: 80 },
      showEndpoints: false,
      style: { stroke: DEFAULT_DRAWING_STROKE, ...style },
    },
    { left: 0, top: 0, right: 100, bottom: 100 },
    1,
  )
}

describe('shared line styles', () => {
  it.each([
    { strokeStyle: 'solid', arrow: undefined, fills: 0 },
    { strokeStyle: 'dashed', arrow: undefined, fills: 0 },
    { strokeStyle: 'dotted', arrow: undefined, fills: 0 },
    { arrow: 'start', fills: 1 },
    { arrow: 'end', fills: 1 },
    { arrow: 'both', fills: 2 },
  ])('renders $strokeStyle$arrow through the same line primitive', ({ strokeStyle, arrow, fills }) => {
    const result = commands({ ...(strokeStyle ? { strokeStyle } : {}), ...(arrow ? { arrow } : {}) })
    expect(result.filter((command) => command.kind === 'stroke')).toHaveLength(1)
    expect(result.filter((command) => command.kind === 'fill')).toHaveLength(fills)
    expect(result[0]).toMatchObject({
      kind: 'stroke',
      dash: strokeStyle === 'solid' ? [] : expect.any(Array),
    })
  })

  it('keeps arrowheads at the clipped ends', () => {
    const result = builder.line(
      {
        kind: 'line',
        a: { x: 20, y: 20 },
        b: { x: 80, y: 80 },
        extend: 'both',
        showEndpoints: false,
        style: { stroke: DEFAULT_DRAWING_STROKE, arrow: 'both' },
      },
      { left: 0, top: 0, right: 100, bottom: 100 },
      1,
    )
    expect(result[0]).toMatchObject({
      kind: 'stroke',
      paths: [[{ x: 0.5, y: 0.5 }, { x: 100.5, y: 100.5 }]],
    })
    expect(result.filter((command) => command.kind === 'fill')).toHaveLength(2)
  })
})
