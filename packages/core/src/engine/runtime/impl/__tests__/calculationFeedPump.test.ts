/**
 * 计算行情泵：首帧立即推送，其后一个窗口只推一条最新帧。
 */
import { describe, expect, it } from 'vitest'

import { DATA_CHANGE_KINDS, type DataChangeKind } from '@/data/buffer/types.js'
import { type BarsSelection, seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import { InstrumentType } from '@/data/provider/types.js'
import type { KLineData } from '@/foundation/types/price.js'
import {
  createCalculationFeedPump,
  type CalculationFeedFrame,
  type CalculationFeedPump,
  type CalculationFeedUpdate,
} from '../calculationFeedPump.js'

const BARS: readonly KLineData[] = [
  { timestamp: 1, open: 1, high: 2, low: 1, close: 2, volume: 10 },
  { timestamp: 2, open: 2, high: 3, low: 2, close: 3, volume: 20 },
]

const SELECTION: BarsSelection = {
  kind: 'bars',
  source: 'test',
  instrumentKey: 'TEST',
  period: '1min',
  adjustment: 'none',
  barAggregation: 'original',
}

const INSTRUMENT: InstrumentDescriptor = {
  id: 'test:TEST',
  source: 'test',
  symbol: 'TEST',
  name: 'TEST',
  instrumentType: InstrumentType.Forex,
  exchange: 'TEST',
  capabilities: {},
}

/** 一次更新；默认是末根变化。 */
function update(overrides: Partial<CalculationFeedUpdate> = {}): CalculationFeedUpdate {
  return {
    selection: SELECTION,
    instrument: INSTRUMENT,
    data: BARS,
    kind: DATA_CHANGE_KINDS.tail,
    start: 1,
    live: true,
    ...overrides,
  }
}

/** 手工调度器：测试在需要时才冲刷，不依赖真实定时器。 */
function harness(ready?: (feedKey: string) => boolean) {
  const frames: CalculationFeedFrame[] = []
  let scheduled: (() => void) | null = null
  const pump = createCalculationFeedPump({
    publish: (frame) => frames.push(frame),
    schedule: (run) => {
      scheduled = run
      return () => {
        scheduled = null
      }
    },
    ...(ready === undefined ? {} : { ready }),
  })
  return {
    pump,
    frames,
    hasPendingWindow: () => scheduled !== null,
    flush() {
      const run = scheduled
      scheduled = null
      run?.()
    },
  }
}

/** 建立序列：首帧立即推送，之后再进入合并窗口。 */
function prime(pump: CalculationFeedPump): void {
  pump.push(update())
}

describe('calculation feed pump', () => {
  it('publishes the first frame of a series immediately', () => {
    const { pump, frames, hasPendingWindow } = harness()

    pump.push(update())

    expect(frames).toHaveLength(1)
    expect(frames[0]!.revision).toBe(1)
    expect(hasPendingWindow()).toBe(false)
  })

  it('merges one window into a single frame with one revision', () => {
    const { pump, frames, flush, hasPendingWindow } = harness()
    prime(pump)

    pump.push(update({ start: 1 }))
    pump.push(update({ start: 1 }))
    pump.push(update({ start: 1 }))

    expect(frames).toHaveLength(1)
    expect(hasPendingWindow()).toBe(true)
    flush()

    expect(frames).toHaveLength(2)
    expect(frames[1]!.revision).toBe(2)
    flush()
    expect(frames).toHaveLength(2)
  })

  it.each([
    { name: '末根两次变化仍按末根', kinds: [DATA_CHANGE_KINDS.tail, DATA_CHANGE_KINDS.tail], starts: [1, 1], kind: DATA_CHANGE_KINDS.tail, start: 1 },
    { name: '收线追加覆盖末根变化', kinds: [DATA_CHANGE_KINDS.tail, DATA_CHANGE_KINDS.append], starts: [1, 2], kind: DATA_CHANGE_KINDS.append, start: 1 },
    { name: '整体替换覆盖一切', kinds: [DATA_CHANGE_KINDS.append, DATA_CHANGE_KINDS.replace], starts: [2, 0], kind: DATA_CHANGE_KINDS.replace, start: 0 },
    { name: '历史修正保留最早起点', kinds: [DATA_CHANGE_KINDS.tail, DATA_CHANGE_KINDS.correct], starts: [1, 0], kind: DATA_CHANGE_KINDS.correct, start: 0 },
  ])('merges $name', ({ kinds, starts, kind, start }) => {
    const { pump, frames, flush } = harness()
    prime(pump)

    pump.push(update({ kind: kinds[0] as DataChangeKind, start: starts[0]! }))
    pump.push(update({ kind: kinds[1] as DataChangeKind, start: starts[1]! }))
    flush()

    expect(frames).toHaveLength(2)
    expect(frames[1]!.kind).toBe(kind)
    expect(frames[1]!.start).toBe(start)
  })

  it('keeps the newest realtime bar of the window', () => {
    const { pump, frames, flush } = harness()
    prime(pump)
    const earlier = { barTime: 1, time: 1, closed: false }
    const latest = { barTime: 2, time: 2, closed: false }

    pump.push(update({ realtime: earlier }))
    pump.push(update({ realtime: latest }))
    flush()

    expect(frames[1]!.realtime).toEqual(latest)
  })

  it('publishes one frame per series with separate revisions', () => {
    const { pump, frames, flush } = harness()
    const other: BarsSelection = { ...SELECTION, instrumentKey: 'OTHER' }

    pump.push(update())
    pump.push(update({ selection: other }))
    pump.push(update())
    pump.push(update({ selection: other }))
    flush()

    expect(frames.map((frame) => frame.revision)).toEqual([1, 2, 3, 4])
    expect(frames.slice(2).map((frame) => frame.selection.instrumentKey)).toEqual([
      'TEST',
      'OTHER',
    ])
  })

  it('defers while the feed is busy and publishes after it goes idle', () => {
    let busy = true
    const { pump, frames, flush } = harness(() => !busy)

    pump.push(update())
    expect(frames).toHaveLength(0)

    flush()
    expect(frames).toHaveLength(0)

    busy = false
    flush()
    expect(frames).toHaveLength(1)
    expect(frames[0]!.revision).toBe(1)
  })

  it('drops the pending frame of a forgotten series', () => {
    const { pump, frames, flush } = harness()
    prime(pump)

    pump.push(update())
    pump.forget(seriesSelectionKey(SELECTION))
    flush()

    expect(frames).toHaveLength(1)
  })

  it('stops publishing after dispose', () => {
    const { pump, frames, flush } = harness()
    prime(pump)

    pump.push(update())
    pump.dispose()
    flush()

    expect(frames).toHaveLength(1)
  })
})
