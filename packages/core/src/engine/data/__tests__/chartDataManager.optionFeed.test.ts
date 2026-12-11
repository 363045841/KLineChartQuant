/**
 * ChartDataManager 的期权上下文接线：映射来自配置层，数据走注入端口，未注入即空。
 *
 * 这是第二条接线（图表临时计算），与计算行情的接线必须表现一致。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TestChartDataManager } from './helpers/chartDataManagerTestKit'
import {
  createTestChartDataManager,
  createTestProvider,
  makeBarsPage,
  makeKLine,
  makeTestSymbolSpec,
  registerTestProvider,
  setupChartDataManagerTest,
  teardownChartDataManagerTest,
} from './helpers/chartDataManagerTestKit'

describe('ChartDataManager 期权上下文', () => {
  let manager: TestChartDataManager | null = null
  let document: Document

  beforeEach(() => {
    document = setupChartDataManagerTest()
  })

  afterEach(() => {
    teardownChartDataManagerTest(manager)
    manager = null
  })

  it('未注入数据端时三条序列都返回空数组，品种映射照常给出', async () => {
    registerTestProvider(
      createTestProvider({
        fetchBars: {
          async fetch() {
            return makeBarsPage([makeKLine(Date.now())], { instrumentId: 'test:BTCUSDT' })
          },
        },
      }),
    )
    manager = createTestChartDataManager(document).manager
    await manager.setPrimaryMarket(makeTestSymbolSpec('BTCUSDT'))
    const context = await manager.withIndicatorMarketContext(
      manager.getData(),
      async (market) => market,
    )

    expect(context.symbol).toBe('BTCUSDT')
    expect(context.optionUnderlying).toBe('BTC')
    await expect(context.loadOptionLevels({ underlying: 'BTC' })).resolves.toEqual([])
    await expect(context.loadOptionVolHistory({ underlying: 'BTC' })).resolves.toEqual([])
    await expect(context.loadOptionHistorical({ underlying: 'BTC' })).resolves.toEqual([])
  })
})
