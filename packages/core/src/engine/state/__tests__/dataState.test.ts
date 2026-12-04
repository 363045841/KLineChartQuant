/** dataState 单元测试：验证活动选择和强类型业务快照原子发布。 */
import { describe, expect, it } from 'vitest'

import {
  type BarsSelection,
  SERIES_SELECTION_KIND,
  type SeriesSelection,
  type TimeShareSelection,
} from '@/data/buffer/seriesSelection'
import { ACTIVE_BUFFER_KIND, createDataState } from '../dataState'

const testInstrument = {
  id: 'gotdx:stock:600000',
  source: 'gotdx',
  symbol: '600000',
  name: '600000',
  instrumentType: 'stock',
  exchange: 'SH',
  providerRef: {},
  capabilities: {},
} as const

const barsSelection: BarsSelection = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: '["CN","SH","600000"]',
  source: 'gotdx',
  period: 'D',
  adjustment: 'none',
  barAggregation: 'original',
}

describe('dataState', () => {
  it('publishes selection, data and loading atomically', () => {
    const state = createDataState()
    const snapshots: Array<{
      selection: SeriesSelection | null
      length: number
      loading: boolean
    }> = []
    const record = () => {
      snapshots.push({
        selection: state.readonly.activeSelection.peek(),
        length: state.readonly.data.peek().length,
        loading: state.readonly.loading.peek(),
      })
    }
    state.readonly.activeSelection.subscribe(record)
    state.readonly.data.subscribe(record)
    state.readonly.loading.subscribe(record)

    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: barsSelection,
      instrument: testInstrument,
      data: [{ timestamp: 1, open: 1, high: 1, low: 1, close: 1 }],
      loading: true,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })

    expect(state.readonly.activeSelection()).toBe(barsSelection)
    expect(state.readonly.data()).toHaveLength(1)
    expect(state.readonly.loading()).toBe(true)
    expect(state.readonly.dataRevision()).toBe(1)
    for (const snapshot of snapshots) {
      expect(snapshot).toEqual({ selection: barsSelection, length: 1, loading: true })
    }
  })

  it('only advances dataRevision when the active selection or data changes', () => {
    const state = createDataState()
    const data = [{ timestamp: 1, open: 1, high: 1, low: 1, close: 1 }]
    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: barsSelection,
      instrument: testInstrument,
      data,
      loading: true,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })
    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: barsSelection,
      instrument: testInstrument,
      data,
      loading: false,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })
    expect(state.readonly.dataRevision()).toBe(1)

    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: barsSelection,
      instrument: testInstrument,
      data: [...data],
      loading: false,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })
    expect(state.readonly.dataRevision()).toBe(2)
  })

  it('reset clears the complete active snapshot', () => {
    const state = createDataState()
    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: barsSelection,
      instrument: testInstrument,
      data: [],
      loading: true,
      error: 'failed',
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })

    state.actions.reset()

    expect(state.readonly.activeSelection()).toBeNull()
    expect(state.readonly.data()).toEqual([])
    expect(state.readonly.loading()).toBe(false)
    expect(state.readonly.error()).toBeNull()
  })

  it('publishes time-share metadata with its discriminated snapshot', () => {
    const state = createDataState()
    const range = {
      instrumentId: 'gotdx:stock:1:600519',
      timezone: 'Asia/Shanghai',
      requestedDays: 1,
      olderData: 'unknown' as const,
      days: [{ tradingDate: '2026-08-06' as const, preClose: 10, data: [] }],
    }
    const selection: TimeShareSelection = {
      kind: SERIES_SELECTION_KIND.timeShare,
      instrumentKey: '["CN","SH","600519"]',
      source: 'gotdx',
      tradingDate: '2026-08-06',
    }

    state.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.timeShare,
      selection,
      instrument: null,
      data: [{ timestamp: 1, price: 10, average: 10 }],
      loading: false,
      error: null,
      timezone: range.timezone,
      timeShareRange: range,
      timeSharePreClose: 10,
    })

    expect(state.readonly.timeShareRange()).toBe(range)
    expect(state.readonly.timeSharePreClose()).toBe(10)
    expect(state.readonly.activeSelection()).toBe(selection)
  })
})
