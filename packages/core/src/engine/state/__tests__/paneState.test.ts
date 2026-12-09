import { describe, expect, it } from 'vitest'
import { createPaneState } from '../paneState'

/** 布局独立于指标目录与轴配置。 */
function createState() {
  return createPaneState()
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
})
