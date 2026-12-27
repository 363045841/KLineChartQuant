/** 轴布局快照测试：Pane 轴带、corner 时间轴格、宽度与相等的语义。 */
import type { PaneGeometry } from '@/engine/pane/types.js'
import { describe, expect, it } from 'vitest'
import {
  chartAxisLayoutEqual,
  createChartAxisLayout,
  createEmptyChartAxisLayout,
} from '../impl/chartAxisLayout.js'

type PaneAxisColumn = PaneGeometry['axisColumns'][number]

const column = (axisId: string, side: 'left' | 'right', left = 0, width = 40): PaneAxisColumn => ({
  axisId,
  side,
  left,
  width,
})

const pane = (
  id: string,
  top: number,
  height: number,
  axisColumns: ReadonlyArray<PaneAxisColumn>,
): PaneGeometry => ({
  id,
  top,
  height,
  leftAxisWidth: axisColumns.some((entry) => entry.side === 'left') ? 40 : 0,
  rightAxisWidth: axisColumns.some((entry) => entry.side === 'right') ? 40 : 0,
  axisColumns,
})

describe('createChartAxisLayout', () => {
  it('maps panes into axis bands and marks the bottom-right corner band', () => {
    const layout = createChartAxisLayout(
      [
        pane('main', 0, 400, [column('axis:main:price', 'left'), column('axis:main:rsi', 'right')]),
        pane('sub', 400, 200, [column('axis:sub:macd', 'right')]),
      ],
      24,
      48,
      96,
    )

    expect(layout).toEqual({
      leftWidth: 48,
      rightWidth: 96,
      timeAxisHeight: 24,
      bands: [
        {
          key: 'left-main',
          kind: 'pane',
          side: 'left',
          top: 0,
          height: 400,
          columns: [column('axis:main:price', 'left')],
        },
        {
          key: 'right-main',
          kind: 'pane',
          side: 'right',
          top: 0,
          height: 400,
          columns: [column('axis:main:rsi', 'right')],
        },
        {
          key: 'corner-right-sub',
          kind: 'corner',
          side: 'right',
          top: 600,
          height: 24,
          columns: [column('axis:sub:macd', 'right')],
        },
      ],
    })
  })

  it('omits the right band when no pane exposes a right axis', () => {
    const layout = createChartAxisLayout(
      [pane('main', 0, 400, [column('axis:main:price', 'left')])],
      24,
      40,
      0,
    )
    expect(layout.bands).toHaveLength(1)
    expect(layout.rightWidth).toBe(0)
  })

  it('keeps the last right band as a pane band when the time axis is absent', () => {
    const layout = createChartAxisLayout(
      [pane('main', 0, 400, [column('axis:main:price', 'right')])],
      0,
      0,
      40,
    )
    expect(layout).toEqual({
      leftWidth: 0,
      rightWidth: 40,
      timeAxisHeight: 0,
      bands: [
        {
          key: 'right-main',
          kind: 'pane',
          side: 'right',
          top: 0,
          height: 400,
          columns: [column('axis:main:price', 'right')],
        },
      ],
    })
  })

  it('compares snapshots by value and keeps empty snapshots immutable', () => {
    const first = createEmptyChartAxisLayout(24)
    const second = createChartAxisLayout([], 24, 0, 0)
    expect(chartAxisLayoutEqual(first, second)).toBe(true)
    expect(Object.isFrozen(first)).toBe(true)
    expect(chartAxisLayoutEqual(first, createEmptyChartAxisLayout(30))).toBe(false)
  })
})
