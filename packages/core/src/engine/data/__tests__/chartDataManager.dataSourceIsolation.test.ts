/** ChartDataManager 行情来源隔离测试：不同市场品种不得复用同一 Buffer。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TestChartDataManager } from './helpers/chartDataManagerTestKit'
import {
  createTestChartDataManager,
  createTestDocument,
  createTestProvider,
  instrumentFor,
  makeBarsPage,
  makeKLine,
  makeTestSymbolSpec,
  registerTestProvider,
  unregisterTestProvider,
} from './helpers/chartDataManagerTestKit'

describe('ChartDataManager data source isolation', () => {
  let manager: TestChartDataManager | null = null
  let document: Document

  beforeEach(() => {
    document = createTestDocument()
  })

  afterEach(() => {
    manager?.destroy()
    manager = null
    unregisterTestProvider()
    vi.unstubAllGlobals()
  })

  it('does not reuse primary data across unified markets', async () => {
    let fetchCount = 0
    registerTestProvider(
      createTestProvider({
        fetchBars: {
          async fetch() {
            fetchCount++
            return makeBarsPage([makeKLine(Date.now())], {
              instrumentId: 'test:000001',
              olderData: 'unknown',
            })
          },
        },
      }),
    )
    manager = createTestChartDataManager(document, { viewport: { scrollLeft: 800 } }).manager
    await manager.setPrimaryMarket(
      makeTestSymbolSpec('000001', {
        market: 'CN',
        instrument: { ...instrumentFor('000001'), id: 'test:CN:000001' },
      }),
    )
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))
    // 首屏按单页上限分页装填，首个市场本身可能不止一次请求；换市场后请求数按同一倍数增长。
    const firstMarketCalls = fetchCount

    await manager.setPrimaryMarket(
      makeTestSymbolSpec('000001', {
        market: 'HK',
        instrument: { ...instrumentFor('000001'), id: 'test:HK:000001', sessionId: 'HK' },
      }),
    )
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    expect(fetchCount).toBe(firstMarketCalls * 2)
  })
})
