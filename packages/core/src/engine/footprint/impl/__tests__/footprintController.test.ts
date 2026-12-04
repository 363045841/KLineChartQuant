/** 足迹控制器：状态需求驱动、历史优先、当前 bar 让位与生命周期。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FOOTPRINT_ROW_MODES } from '@/components/footprint/types.js'
import type { FootprintRange, FootprintSnapshot } from '@/data/footprint/types.js'
import type { FootprintSeriesHandle } from '@/data/service/index.js'
import {
  createStateFixture,
  makeBars,
  OLD_BASE,
  wireBar,
} from '@/engine/__tests__/helpers/footprintTestKit.js'
import { asReadonlySignal, createSignal } from '@/foundation/reactivity/signal.js'
import { createFootprintController, type FootprintDataPort } from '../footprintController.js'

/** 让调度循环把已排队的微任务跑完；不推进定时器。 */
async function flush(): Promise<void> {
  for (let index = 0; index < 20; index++) await Promise.resolve()
}

/** 真实状态 + 真实控制器 + 可控数据入口。 */
function createHarness() {
  const fixture = createStateFixture()
  const covered = new Set<number>()
  const loads: FootprintRange[][] = []
  const refreshes: FootprintRange[] = []
  const created: string[] = []
  const snapshot = createSignal<FootprintSnapshot>({ revision: 0, bars: new Map() })
  let gate: Promise<void> | null = null
  let releaseGate: (() => void) | null = null
  let loadFailures = 0
  let createFailures = 0
  const handle: FootprintSeriesHandle = {
    snapshot: asReadonlySignal(snapshot),
    load: async (ranges) => {
      loads.push([...ranges])
      if (gate !== null) await gate
      if (loadFailures > 0) {
        loadFailures -= 1
        throw new Error('load failed')
      }
      for (const range of ranges) covered.add(range.from)
    },
    refresh: async (range) => {
      refreshes.push(range)
    },
    has: (timestamp) => covered.has(timestamp),
    dispose: () => {},
  }
  const data: FootprintDataPort = {
    footprint: (_spec, options) => {
      if (createFailures > 0) {
        createFailures -= 1
        throw new Error('series unavailable')
      }
      created.push(options.rowSize)
      return handle
    },
  }
  const controller = createFootprintController({
    data,
    demand$: fixture.state.readonly.demand,
    setSnapshot: (value) => fixture.state.actions.setSnapshot(value),
    scheduleDraw: () => {},
  })

  return {
    ...fixture,
    controller,
    loads,
    refreshes,
    created,
    holdLoads(): void {
      gate = new Promise<void>((resolve) => {
        releaseGate = resolve
      })
    },
    releaseLoads(): void {
      releaseGate?.()
      releaseGate = null
      gate = null
    },
    failNextLoads(count: number): void {
      loadFailures = count
    },
    failNextCreates(count: number): void {
      createFailures = count
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('FootprintController', () => {
  it('starts the first range immediately when footprint mode is enabled', async () => {
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.setVisible(0, 3)
    await flush()
    expect(h.loads).toHaveLength(0)

    h.enableFootprint()
    await flush()
    expect(h.loads).toEqual([
      [
        { from: OLD_BASE, to: OLD_BASE + 60_000 },
        { from: OLD_BASE + 60_000, to: OLD_BASE + 120_000 },
        { from: OLD_BASE + 120_000, to: OLD_BASE + 180_000 },
      ],
    ])
    expect(h.refreshes).toHaveLength(0)
    h.controller.dispose()
  })

  it('refreshes the live bar only after visible history is covered', async () => {
    const h = createHarness()
    const base = Date.now() - 150_000
    h.publishBars(makeBars(base))
    h.enableFootprint()
    h.setVisible(0, 3)
    await flush()

    expect(h.loads[0]).toEqual([
      { from: base, to: base + 60_000 },
      { from: base + 60_000, to: base + 120_000 },
    ])
    const live = h.refreshes[0]
    expect(live?.from).toBe(base + 120_000)
    expect(live?.to).toBeGreaterThanOrEqual(base + 120_000)
    h.controller.dispose()
  })

  it('does not refresh the live bar while a history load is in flight', async () => {
    const h = createHarness()
    h.holdLoads()
    h.publishBars(makeBars(Date.now() - 150_000))
    h.enableFootprint()
    h.setVisible(0, 3)
    await flush()
    expect(h.loads).toHaveLength(1)
    expect(h.refreshes).toHaveLength(0)

    h.releaseLoads()
    await flush()
    expect(h.refreshes).toHaveLength(1)
    h.controller.dispose()
  })

  it('continues from the left when the viewport moves right', async () => {
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE, 5))
    h.enableFootprint()
    h.setVisible(0, 2)
    await flush()
    expect(h.loads[0]).toEqual([
      { from: OLD_BASE, to: OLD_BASE + 60_000 },
      { from: OLD_BASE + 60_000, to: OLD_BASE + 120_000 },
    ])

    h.setVisible(2, 5)
    await flush()
    expect(h.loads[1]).toEqual([
      { from: OLD_BASE + 120_000, to: OLD_BASE + 180_000 },
      { from: OLD_BASE + 180_000, to: OLD_BASE + 240_000 },
      { from: OLD_BASE + 240_000, to: OLD_BASE + 300_000 },
    ])
    h.controller.dispose()
  })

  it('keeps the series when a new bar arrives and loads only the new range', async () => {
    const h = createHarness()
    h.settings.set({
      ...h.settings.peek(),
      footprintRowMode: FOOTPRINT_ROW_MODES.AverageRange,
      footprintRowPeriod: 1,
      footprintTargetRows: 2,
    })
    h.publishBars(makeBars(OLD_BASE, 3))
    h.enableFootprint()
    h.setVisible(0, 3)
    await flush()
    expect(h.created).toEqual(['0.8'])
    expect(h.loads).toHaveLength(1)

    h.publishBars([
      ...makeBars(OLD_BASE, 3),
      { timestamp: OLD_BASE + 180_000, open: 1, high: 10, low: 0.5, close: 2 },
    ])
    h.setVisible(0, 4)
    await flush()

    // 振幅变化不再重建序列，只补新增的可见 bar，旧桶保持可用。
    expect(h.created).toEqual(['0.8'])
    expect(h.loads[1]).toEqual([{ from: OLD_BASE + 180_000, to: OLD_BASE + 240_000 }])
    h.controller.dispose()
  })

  it.each([
    { name: 'metric', patch: { footprintMetric: 'turnover' as const }, expected: ['1'] },
    { name: 'row size', patch: { footprintTicksPerRow: 20 }, expected: ['1', '2'] },
  ])('rebuilds the series only when $name changes', async ({ patch, expected }) => {
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.enableFootprint()
    await flush()

    h.settings.set({ ...h.settings.peek(), ...patch })
    await flush()
    expect(h.created).toEqual(expected)
    h.controller.dispose()
  })

  it('projects buckets into the render state', async () => {
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.enableFootprint()
    h.setVisible(0, 3)
    await flush()
    h.state.actions.setSnapshot({ revision: 1, bars: new Map([[OLD_BASE, wireBar(OLD_BASE)]]) })

    const render = h.state.readonly.renderState.peek()
    expect(render?.series.bars[0]?.cells[0]?.ask).toBe('2')
    expect(render?.series.bars[1]).toBeUndefined()
    h.controller.dispose()
  })

  it('retries a failed history batch once before continuing', async () => {
    vi.useFakeTimers()
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.enableFootprint()
    h.setVisible(0, 3)
    h.failNextLoads(1)

    await flush()
    expect(h.loads).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(1_000)
    await flush()
    expect(h.loads).toHaveLength(2)
    expect(h.loads[1]).toEqual(h.loads[0])
    h.controller.dispose()
  })

  it('cools down a batch that keeps failing and continues with the next one', async () => {
    vi.useFakeTimers()
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE, 20))
    h.enableFootprint()
    h.setVisible(0, 20)
    h.failNextLoads(2)

    await flush()
    expect(h.loads).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(1_000)
    await flush()
    // 第二批仍失败后进入冷却，循环改用下一批未覆盖区间而不是卡在这里。
    expect(h.loads).toHaveLength(3)
    expect(h.loads[2]?.[0]?.from).toBe(OLD_BASE + 16 * 60_000)
    h.controller.dispose()
  })

  it('recovers when series creation fails after the demand changes', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.failNextCreates(100)
    h.enableFootprint()
    await flush()
    expect(h.created).toEqual([])
    expect(h.loads).toHaveLength(0)

    // 参数变化仍无法建序列；只要失败结束后的下一次需求变化到来，控制器会重新尝试。
    h.settings.set({ ...h.settings.peek(), footprintTicksPerRow: 20 })
    await flush()
    expect(h.created).toEqual([])

    h.failNextCreates(0)
    h.setVisible(0, 3)
    await flush()
    expect(h.created).toEqual(['2'])
    expect(h.loads).toHaveLength(1)
    h.controller.dispose()
    errorLog.mockRestore()
  })

  it('stops loading after dispose', async () => {
    const h = createHarness()
    h.publishBars(makeBars(OLD_BASE))
    h.enableFootprint()
    h.setVisible(0, 3)
    await flush()
    const calls = h.loads.length
    h.controller.dispose()
    h.setVisible(0, 3)
    await flush()
    expect(h.loads).toHaveLength(calls)
  })
})
