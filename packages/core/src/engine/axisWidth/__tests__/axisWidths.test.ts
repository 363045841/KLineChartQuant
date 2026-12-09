/** 轴宽估算：把各轴的标签宽度需求换算成两侧轴带宽度与列宽，不做跨帧缓存。 */
import { describe, expect, it } from 'vitest'
import { layoutSideAxisColumns } from '../impl/axisColumns.js'
import { estimateAxisWidths, resolveAxisWidth } from '../impl/axisWidths.js'

/** 单条轴的宽度需求。 */
function axis(
  axisId: string,
  paneId: string,
  side: 'left' | 'right',
  staticWidth: number,
  overlayWidth = 0,
) {
  return { axisId, paneId, side, staticWidth, overlayWidth }
}

describe('estimateAxisWidths', () => {
  it('同一窗格同侧按列求和，不同窗格取最宽一层', () => {
    const layout = estimateAxisWidths({
      axes: [
        axis('main', 'main', 'right', 48),
        axis('sub', 'sub', 'right', 96),
        axis('second', 'sub', 'right', 64),
      ],
    })
    expect(layout.byAxis).toEqual({ main: 48, sub: 96, second: 64 })
    expect(layout.right).toBe(Math.max(48, 96 + 64))
    const columns = layoutSideAxisColumns(['sub', 'second'], layout.byAxis, layout.right, 'right')
    expect(columns).toEqual([
      { axisId: 'sub', side: 'right', left: 0, width: 96 },
      { axisId: 'second', side: 'right', left: 96, width: 64 },
    ])
  })

  it('左右两侧分别取本帧最宽需求，互不累加', () => {
    const layout = estimateAxisWidths({
      axes: [axis('main', 'main', 'right', 48, 120), axis('left', 'main', 'left', 64)],
    })
    expect(layout.right).toBe(120)
    expect(layout.left).toBe(64)
  })

  it.each([
    { floor: 60, requested: 40, committed: 67, expected: 67 },
    { floor: 60, requested: 80, committed: 67, expected: 80 },
    { floor: 60, requested: 0, committed: null, expected: 60 },
    { floor: 60, requested: 48, committed: null, expected: 60 },
  ])('resolveAxisWidth($floor, $requested, $committed) = $expected', (input) => {
    expect(resolveAxisWidth(input.floor, input.requested, input.committed)).toBe(input.expected)
  })
})
