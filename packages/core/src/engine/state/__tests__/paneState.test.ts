import { describe, expect, it } from 'vitest'
import { createChartAxisLayout } from '@/engine/axisLayout/impl/chartAxisLayout.js'
import { createPaneState } from '../paneState'

/** 布局独立于指标目录与轴配置。 */
function createState() {
  return createPaneState(24)
}

describe('paneState', () => {
  it('commitLayout publishes ratios and specs atomically', () => {
    const m = createState()
    const snaps: Array<{ ratios: number; specs: number }> = []
    m.readonly.paneRatios.subscribe(() => {
      snaps.push({
        ratios: Object.keys(m.readonly.paneRatios.peek()).length,
        specs: m.readonly.paneSpecs.peek().length,
      })
    })
    m.readonly.paneSpecs.subscribe(() => {
      snaps.push({
        ratios: Object.keys(m.readonly.paneRatios.peek()).length,
        specs: m.readonly.paneSpecs.peek().length,
      })
    })

    m.actions.commitLayout([{ id: 'main', ratio: 1 }])

    expect(m.readonly.paneRatios()).toEqual({ main: 1 })
    expect(m.readonly.paneSpecs()).toEqual([{ id: 'main', ratio: 1 }])
    for (const snapshot of snaps) expect(snapshot).toEqual({ ratios: 1, specs: 1 })
  })

  it('commitLayout copies ratios and specs', () => {
    const m = createState()
    const specs = [{ id: 'main', ratio: 1 }]
    m.actions.commitLayout(specs)
    specs[0]!.ratio = 0.5
    expect(m.readonly.paneRatios().main).toBe(1)
    expect(m.readonly.paneSpecs()[0]?.ratio).toBe(1)
  })

  it('restores independent pane layouts for kline and timeshare workspaces', () => {
    const m = createState()
    m.actions.restoreWorkspaces({
      kline: {
        instances: [],
        paneSpecs: [
          { id: 'main', ratio: 0.75 },
          { id: 'RSI_0', ratio: 0.25 },
        ],
        axes: {},
      },
      timeshare: {
        instances: [],
        paneSpecs: [{ id: 'main', ratio: 1 }],
        axes: {},
      },
    })

    expect(m.readonly.paneSpecs.peek().map((spec) => spec.id)).toEqual(['main', 'RSI_0'])
    expect(m.readonly.paneRatios.peek()).toEqual({ main: 0.75, RSI_0: 0.25 })

    m.actions.setActiveWorkspace('timeshare')
    expect(m.readonly.paneSpecs.peek()).toEqual([{ id: 'main', ratio: 1 }])
  })

  it('commits pane geometry and axis layout atomically and skips equal snapshots', () => {
    const m = createState()
    let notifications = 0
    m.readonly.paneGeometry.subscribe(() => {
      notifications += 1
    })
    m.readonly.axisLayout.subscribe(() => {
      notifications += 1
    })
    const geometry = [
      {
        id: 'main',
        top: 0,
        height: 400,
        leftAxisWidth: 40,
        rightAxisWidth: 80,
        axisColumns: [{ axisId: 'axis:main:price', side: 'right' as const, left: 0, width: 80 }],
      },
    ]
    const layout = createChartAxisLayout(geometry, 24, 40, 80)

    m.actions.setGeometry(geometry, layout)
    expect(notifications).toBe(2)
    expect(m.readonly.axisLayout.peek()).toEqual(layout)

    // 内容相同的新对象不得广播，避免每帧重复渲染轴控件。
    m.actions.setGeometry(
      geometry.map((pane) => ({ ...pane, axisColumns: pane.axisColumns.map((column) => ({ ...column })) })),
      createChartAxisLayout(geometry, 24, 40, 80),
    )
    expect(notifications).toBe(2)
  })
})
