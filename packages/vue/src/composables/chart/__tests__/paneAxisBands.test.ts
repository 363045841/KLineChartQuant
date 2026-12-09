/** 轴带布局：Pane 带子只覆盖绘图区，右侧最后一条轴列进入时间轴 corner 带。 */
import type { PaneGeometry } from '@363045841yyt/klinechart-core/controllers'
import { describe, expect, it } from 'vitest'
import { createPaneAxisBands } from '../paneAxisBands.js'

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
  leftAxisWidth: axisColumns.some((column) => column.side === 'left') ? 40 : 0,
  rightAxisWidth: axisColumns.some((column) => column.side === 'right') ? 40 : 0,
  axisColumns,
})

describe('createPaneAxisBands', () => {
  it('左侧带子停在绘图区，右侧最后一条轴列单独进入 corner 带', () => {
    const bands = createPaneAxisBands(
      [
        pane('main', 0, 400, [
          column('axis:main:price', 'left'),
          column('axis:main:indicator', 'right'),
        ]),
        pane('sub', 400, 200, [column('axis:sub:indicator', 'right')]),
      ],
      24,
    )

    expect(bands).toEqual([
      {
        key: 'left-main',
        side: 'left',
        top: 0,
        height: 400,
        columns: [column('axis:main:price', 'left')],
      },
      {
        key: 'right-main',
        side: 'right',
        top: 0,
        height: 400,
        columns: [column('axis:main:indicator', 'right')],
      },
      {
        key: 'corner-right-sub',
        side: 'right',
        top: 600,
        height: 24,
        columns: [column('axis:sub:indicator', 'right')],
      },
    ])
  })

  it('没有右侧轴列时不生成 corner 带', () => {
    const bands = createPaneAxisBands(
      [pane('main', 0, 400, [column('axis:main:price', 'left')])],
      24,
    )

    expect(bands.map((band) => band.key)).toEqual(['left-main'])
  })

  it('底部时间轴高度为 0 时最后一条右轴退回普通 Pane 带', () => {
    const bands = createPaneAxisBands(
      [pane('main', 0, 400, [column('axis:main:price', 'right')])],
      0,
    )

    expect(bands).toEqual([
      {
        key: 'right-main',
        side: 'right',
        top: 0,
        height: 400,
        columns: [column('axis:main:price', 'right')],
      },
    ])
  })
})
