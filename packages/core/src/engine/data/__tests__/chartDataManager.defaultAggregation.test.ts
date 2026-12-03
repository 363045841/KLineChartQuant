/**
 * 图表缺省聚合口径：数据源声明的修正口径必须真正进入取数请求。
 *
 * Exness 等经纪商的周日短棒与传统 4h 边界只在数据源侧修正；图表若固定按
 * original 取数，修正后的序列永远到不了图上看。这里断言声明值被原样使用，
 * 未声明时仍回落到 original。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BarAggregation } from '@/data/provider/types'

import type { TestChartDataManager } from './helpers/chartDataManagerTestKit'
import {
  createTestChartDataManager,
  createTestDocument,
  createTestProvider,
  makeBarsPage,
  makeKLine,
  makeTestSymbolSpec,
  registerTestProvider,
  unregisterTestProvider,
} from './helpers/chartDataManagerTestKit'

/** 记录每次取数请求的聚合口径，并按查询返回一页日线。 */
function captureAggregations() {
  const seen: BarAggregation[] = []
  const fetch = vi.fn(async (query: { barAggregation: BarAggregation }) => {
    seen.push(query.barAggregation)
    return makeBarsPage([makeKLine(Date.now() - 86_400_000)], { olderData: 'exhausted' })
  })
  return { fetch, seen }
}

describe('ChartDataManager 缺省聚合口径', () => {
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

  it.each([
    ['europe-traditional 声明后按它取数', 'europe-traditional', 'europe-traditional'],
    ['未声明时保留原生周期边界', undefined, 'original'],
  ] as const)('%s', async (_label, declared, expected) => {
    const { fetch, seen } = captureAggregations()
    registerTestProvider(
      createTestProvider({
        fetchBars: { fetch },
        ...(declared === undefined ? {} : { defaultBarAggregation: declared }),
      }),
    )
    manager = createTestChartDataManager(document).manager
    await manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))

    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set([expected]))
  })
})
