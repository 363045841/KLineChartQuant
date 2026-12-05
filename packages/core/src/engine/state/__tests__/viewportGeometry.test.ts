/** 视口几何输入：密度只改变槽距，显示空档只改变缺口槽位上限。 */
import { describe, expect, it } from 'vitest'

import { type BarsSelection, SERIES_SELECTION_KIND } from '@/data/buffer/seriesSelection'
import { KLinePeriod, type InstrumentDescriptor } from '@/data/provider/types'
import { KLINE_DENSITY } from '@/foundation/config/chartSettings'
import { MAX_GAP_SLOTS, VISIBLE_GAP_SLOTS } from '@/foundation/geometry/barSlots'
import { ACTIVE_BUFFER_KIND } from '../dataState'
import { createTestChartStateKernel } from './helpers/createTestChartStateKernel'

const HOUR = 3_600_000

const hourlyInstrument: InstrumentDescriptor = {
  id: 'gotdx:600000',
  source: 'gotdx',
  symbol: '600000',
  name: '浦发银行',
  instrumentType: 'stock',
  exchange: 'SH',
  tickSize: 0.01,
  providerRef: {},
  capabilities: {},
}

const hourlySelection: BarsSelection = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: '["CN","SH","600000"]',
  source: 'gotdx',
  period: KLinePeriod.Min60,
  adjustment: 'none',
  aggregation: 'original',
}

/** 小时序列：第 4 根与第 5 根之间空两小时。 */
function hourlyBars() {
  return [0, 1, 2, 3, 4, 6, 7, 8].map((hour) => ({
    timestamp: Date.UTC(2026, 0, 5) + hour * HOUR,
    open: 10,
    high: 11,
    low: 9,
    close: 10,
  }))
}

describe('viewportGeometry', () => {
  it('切换密度只改变 kGap，kWidth 保持不变', () => {
    const kernel = createTestChartStateKernel({ initialZoomLevel: 10 })
    kernel.viewport.actions.resize(800, 600, 1)

    const before = kernel.viewport.readonly.viewportState.peek()
    kernel.settings.actions.patch({ klineDensity: KLINE_DENSITY.Loose })
    const after = kernel.viewport.readonly.viewportState.peek()

    expect(after.kWidth).toBe(before.kWidth)
    expect(after.kGap).toBeGreaterThan(before.kGap)
  })

  it('显示空档开关切换缺口槽位上限并重新投影', () => {
    const kernel = createTestChartStateKernel()
    kernel.viewport.actions.resize(800, 600, 1)
    kernel.data.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: hourlySelection,
      instrument: hourlyInstrument,
      data: hourlyBars(),
      loading: false,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })

    const hidden = kernel.viewport.readonly.viewSnapshot.peek()
    expect(hidden.slots.maxGapSlots).toBe(MAX_GAP_SLOTS)
    expect(hidden.slots.slotOfIndex(5)).toBe(5)

    kernel.settings.actions.patch({ showGapSlots: true })

    const shown = kernel.viewport.readonly.viewSnapshot.peek()
    expect(kernel.viewportGeometry$().maxGapSlots).toBe(VISIBLE_GAP_SLOTS)
    expect(shown.slots.maxGapSlots).toBe(VISIBLE_GAP_SLOTS)
    expect(shown.slots.slotOfIndex(5)).toBe(6)
    expect(shown.slots.lastSlot).toBe(hidden.slots.lastSlot + 1)
  })
})
