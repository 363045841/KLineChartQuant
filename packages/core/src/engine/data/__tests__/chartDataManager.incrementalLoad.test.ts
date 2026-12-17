/** 覆盖加载契约：一次声明下界，数据层负责翻页、守卫、耗尽与序列切换。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TestChartDataManager } from './helpers/chartDataManagerTestKit'
import {
  createTestChartDataManager,
  createTestProvider,
  MS_PER_DAY,
  makeBarsPage,
  makeKLine,
  makeTestSymbolSpec,
  registerTestProvider,
  setupChartDataManagerTest,
  type TestBarSeries,
  teardownChartDataManagerTest,
} from './helpers/chartDataManagerTestKit'

describe('ChartDataManager coverage', () => {
  let manager: TestChartDataManager | null = null
  let document: Document

  beforeEach(() => {
    document = setupChartDataManagerTest()
  })

  afterEach(() => {
    teardownChartDataManagerTest(manager)
    manager = null
  })

  /**
   * 按游标切片、每页最多 `pageSize` 根的日线源。
   *
   * 短页是数据源的常态（连接器有单请求上限），覆盖循环必须继续请求，不能把第一页当成全部。
   */
  function dailySource(
    dataset: readonly number[],
    olderDataFor: (page: number) => 'available' | 'exhausted' = () => 'available',
    pageSize = 2,
  ) {
    let page = 0
    const fetch = vi.fn(async (query: { beforeTimestamp?: number; limit: number }) => {
      const items = dataset
        .filter(
          (timestamp) => query.beforeTimestamp === undefined || timestamp < query.beforeTimestamp,
        )
        .slice(-Math.min(query.limit, pageSize))
        .map(makeKLine)
      const result = makeBarsPage(items, { olderData: olderDataFor(page) })
      page += 1
      return result
    })
    registerTestProvider(createTestProvider({ fetchBars: { fetch } }))
    return fetch
  }

  it.each([
    ['a covered lower bound', (start: number) => start, 'covered'],
    ['a negative infinite lower bound', () => Number.NEGATIVE_INFINITY, 'exhausted'],
  ] as const)('loads pages serially until %s is resolved', async (_label, bound, expected) => {
    const start = Date.now() - 6 * MS_PER_DAY
    const dataset = Array.from({ length: 6 }, (_, index) => start + index * MS_PER_DAY)
    const fetch = dailySource(dataset, (page) => (page < 3 ? 'available' : 'exhausted'))
    manager = createTestChartDataManager(document).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    await expect(manager.ensureCoverageFrom(bound(start))).resolves.toBe(expected)
    expect(manager.getData().map((bar) => bar.timestamp)).toEqual(dataset)
    // 每次请求都以上一页最早时间为游标，严格向前推进。
    const cursors = fetch.mock.calls.map(([query]) => query.beforeTimestamp)
    expect(cursors[0]).toBeUndefined()
    expect(cursors.slice(1).every((cursor) => cursor !== undefined)).toBe(true)
  })

  it('reports exhaustion without requesting past a source that is already at its end', async () => {
    const start = Date.now() - MS_PER_DAY
    const fetch = dailySource([start, start + MS_PER_DAY], () => 'exhausted', 500)
    manager = createTestChartDataManager(document).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))
    const initialCalls = fetch.mock.calls.length

    await expect(manager.ensureCoverageFrom(start - 30 * MS_PER_DAY)).resolves.toBe('exhausted')

    expect(fetch.mock.calls.length).toBe(initialCalls)
  })

  it('stops when a page brings no new history', async () => {
    const start = Date.now() - MS_PER_DAY
    const samePage = vi.fn(async () => makeBarsPage([makeKLine(start)], { olderData: 'available' }))
    registerTestProvider(createTestProvider({ fetchBars: { fetch: samePage } }))
    manager = createTestChartDataManager(document).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    await expect(manager.ensureCoverageFrom(start - 10 * MS_PER_DAY)).resolves.toBe('exhausted')
    expect(samePage.mock.calls.length).toBe(2)
  })

  it('shares one loop between concurrent requests of the same series', async () => {
    const start = Date.now() - 4 * MS_PER_DAY
    const dataset = Array.from({ length: 4 }, (_, index) => start + index * MS_PER_DAY)
    dailySource(dataset)
    manager = createTestChartDataManager(document).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    const first = manager.ensureCoverageFrom(start)
    const second = manager.ensureCoverageFrom(start)

    expect(first).toBe(second)
    await expect(first).resolves.toBe('covered')
    expect(manager.getData()[0]?.timestamp).toBe(start)
  })

  it('abandons the loop when the active series changes', async () => {
    const start = Date.now() - MS_PER_DAY
    let release!: (value: TestBarSeries) => void
    let page = 0
    const fetch = vi.fn(async () => {
      page += 1
      if (page === 1) return makeBarsPage([makeKLine(start)], { olderData: 'available' })
      return new Promise<TestBarSeries>((resolve) => {
        release = resolve
      })
    })
    registerTestProvider(createTestProvider({ fetchBars: { fetch } }))
    manager = createTestChartDataManager(document).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    const pending = manager.ensureCoverageFrom(start - 10 * MS_PER_DAY)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    const clearing = manager.setPrimaryMarket(null)
    release(makeBarsPage([makeKLine(start - MS_PER_DAY)], { olderData: 'exhausted' }))
    await clearing

    await expect(pending).resolves.toBe('superseded')
  })

  it('passes the visible left edge to ensure API and lets it fill every missing page', async () => {
    const start = Date.now() - 12 * MS_PER_DAY
    const fetch = dailySource(
      Array.from({ length: 12 }, (_, index) => start + index * MS_PER_DAY),
      () => 'available',
      2,
    )
    manager = createTestChartDataManager(document, {
      viewport: {
        scrollLeft: -5,
        visibleRange: { start: 0, end: 2 },
        snapshot: { scroll: -5, grid: { origin: 0, step: 1 } },
      },
    }).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))
    expect(manager.getData()).toHaveLength(2)
    const initialCalls = fetch.mock.calls.length

    manager.checkVisibleRangeGap()
    await vi.waitFor(() => expect(manager!.getData()).toHaveLength(8))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    // 一次视口触发，请求层内部连续补三页，无需再次交互或再次检查缺口。
    expect(fetch.mock.calls.length).toBe(initialCalls + 3)
  })

  it('keeps each request at the base page limit and issues one request per missing page', async () => {
    const start = Date.now() - 3_000 * MS_PER_DAY
    const fetch = dailySource(
      Array.from({ length: 3_000 }, (_, index) => start + index * MS_PER_DAY),
      () => 'available',
      500,
    )
    manager = createTestChartDataManager(document, {
      viewport: {
        scrollLeft: -600,
        visibleRange: { start: 0, end: 500 },
        snapshot: { scroll: -600, grid: { origin: 0, step: 1 } },
      },
    }).manager
    manager.setPrimaryMarket(makeTestSymbolSpec('sh.600000'))
    await vi.waitFor(() => expect(manager!.getData()).toHaveLength(500))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))
    const initialCalls = fetch.mock.calls.length

    manager.checkVisibleRangeGap()
    await vi.waitFor(() => expect(manager!.getData()).toHaveLength(1_500))
    await vi.waitFor(() => expect(manager!.dataBuffer.loading.peek()).toBe(false))

    const coverageCalls = fetch.mock.calls.slice(initialCalls)
    expect(coverageCalls).toHaveLength(2)
    expect(coverageCalls.every(([query]) => query.limit === 500)).toBe(true)
  })
})
