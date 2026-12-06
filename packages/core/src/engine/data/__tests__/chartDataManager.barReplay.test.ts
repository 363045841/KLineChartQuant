/**
 * ChartDataManager 历史回放（Bar Replay）测试：验证零网络开销步进、实时流隔离、
 * 指标时间轴截断投影以及跨周期保留与跨品种自动归零契约。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BarsSelection } from '@/data/buffer/seriesSelection'
import type { StreamFrame, StreamHub } from '@/data/stream/types'
import {
  createTestChartDataManager,
  createTestProvider,
  instrumentFor,
  MS_PER_DAY,
  makeBarsPage,
  makeKLine,
  makeTestSymbolSpec,
  registerTestProvider,
  setupChartDataManagerTest,
  type TestChartDataManager,
  teardownChartDataManagerTest,
} from './helpers/chartDataManagerTestKit'

describe('ChartDataManager Bar Replay', () => {
  let document: Document
  let manager: TestChartDataManager | null = null

  beforeEach(() => {
    document = setupChartDataManagerTest()
  })

  afterEach(() => {
    teardownChartDataManagerTest(manager)
    manager = null
  })

  it('零网络步进：按截断点裁剪可见序列并保留底层完整缓存，步进与恢复不重复拉取网络', async () => {
    const baseTs = Date.UTC(2026, 0, 1)
    const bars = [0, 1, 2, 3, 4].map((offset) => makeKLine(baseTs + offset * MS_PER_DAY))
    const fetchSpy = vi.fn(async () => makeBarsPage(bars))
    registerTestProvider(
      createTestProvider({
        fetchBars: { fetch: fetchSpy },
      }),
    )

    const projectedFeeds: Array<{
      selection: BarsSelection | null
      timestamps: readonly number[] | null
    }> = []
    const harness = createTestChartDataManager(document, {
      projectIndicatorFeed: (selection, timestamps) => {
        projectedFeeds.push({ selection, timestamps })
      },
    })
    manager = harness.manager

    await manager.setPrimaryMarket(makeTestSymbolSpec('600519'))
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(manager.getData()).toHaveLength(5)
    expect(manager.getRawData()).toHaveLength(5)

    // 截断在第 2 根（索引 1）
    manager.setReplayCutoff(bars[1]!.timestamp)
    expect(manager.replayCutoff()).toBe(bars[1]!.timestamp)
    expect(manager.getData().map((b) => b.timestamp)).toEqual([
      bars[0]!.timestamp,
      bars[1]!.timestamp,
    ])
    expect(manager.getRawData()).toHaveLength(5)
    expect(projectedFeeds.at(-1)?.timestamps).toEqual([bars[0]!.timestamp, bars[1]!.timestamp])

    // 单步推进 1 根与跨步推进至末根，全程零额外网络请求
    expect(manager.stepReplay(1)).toBe(bars[2]!.timestamp)
    expect(manager.getData()).toHaveLength(3)
    expect(manager.stepReplay(10)).toBe(bars[4]!.timestamp)
    expect(manager.getData()).toHaveLength(5)
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    // 退出回放后恢复实时无截断时间轴投影
    manager.setReplayCutoff(null)
    expect(manager.replayCutoff()).toBeNull()
    expect(projectedFeeds.at(-1)?.timestamps).toBeNull()
  })

  it('实时流隔离：回放期间新到达的实时 K 线写入底层缓存但不推进可见序列，退出回放立即可见', async () => {
    const baseTs = Date.UTC(2026, 1, 1)
    const bars = [0, 1, 2].map((offset) => makeKLine(baseTs + offset * MS_PER_DAY))
    const frameListeners = new Set<(frame: StreamFrame) => void>()
    const streamHub: StreamHub = {
      subscribe(request) {
        return {
          request,
          onFrame(callback) {
            frameListeners.add(callback)
            return () => {
              frameListeners.delete(callback)
            }
          },
          onEvent(callback) {
            callback({ kind: 'opened', reconnected: false })
            return () => {}
          },
          close() {
            frameListeners.clear()
          },
        }
      },
      resume() {},
      dispose() {},
    }

    registerTestProvider({
      ...createTestProvider({
        fetchBars: { fetch: async () => makeBarsPage(bars, { instrumentId: 'test:600519' }) },
      }),
      source: {
        id: 'test',
        displayName: 'Test',
        liveBars: true,
        capabilities: {
          instrumentTypes: ['stock'],
          bars: { periods: ['D'], adjustments: ['none'] },
        },
      },
    })

    const harness = createTestChartDataManager(document, { streamHub })
    manager = harness.manager
    await manager.setPrimaryMarket(
      makeTestSymbolSpec('600519', {
        instrument: {
          ...instrumentFor('600519'),
          capabilities: {
            bars: { periods: ['D'], adjustments: ['none'] },
            liveBars: true,
          },
        },
      }),
    )
    // 等待异步初始窗口完成后绑定流订阅
    await Promise.resolve()

    manager.setReplayCutoff(bars[1]!.timestamp)
    expect(manager.getData()).toHaveLength(2)

    // 模拟实时流推送未来新柱
    const futureBar = makeKLine(baseTs + 3 * MS_PER_DAY)
    for (const listener of frameListeners) {
      listener({
        seq: 1,
        ts: futureBar.timestamp,
        type: 'bar',
        instrumentId: 'test:600519',
        state: 'forming',
        bar: futureBar,
      })
    }

    expect(manager.getRawData()).toHaveLength(4)
    expect(manager.getData()).toHaveLength(2)

    manager.setReplayCutoff(null)
    expect(manager.getData()).toHaveLength(4)
  })

  it('同品种切周期保留回放截断点，跨品种切换自动清除截断点', async () => {
    const baseTs = Date.UTC(2026, 2, 1)
    const bars = [0, 1, 2, 3].map((offset) => makeKLine(baseTs + offset * MS_PER_DAY))
    registerTestProvider(
      createTestProvider({
        barPeriods: ['D', 'W'],
        fetchBars: {
          fetch: async (query) => ({
            ...makeBarsPage(bars, { instrumentId: query.instrument.id }),
            period: query.period,
          }),
        },
      }),
    )

    const harness = createTestChartDataManager(document)
    manager = harness.manager

    const specDaily = makeTestSymbolSpec('600519', {
      period: 'D',
      instrument: {
        ...instrumentFor('600519'),
        capabilities: { bars: { periods: ['D', 'W'], adjustments: ['none'] } },
      },
    })
    await manager.setPrimaryMarket(specDaily)
    manager.setReplayCutoff(bars[1]!.timestamp)
    expect(manager.replayCutoff()).toBe(bars[1]!.timestamp)

    // 同一品种切换至周线：保留截断点
    await manager.setPrimaryMarket({ ...specDaily, period: 'W' })
    expect(manager.replayCutoff()).toBe(bars[1]!.timestamp)
    expect(manager.getData()).toHaveLength(2)

    // 切换到另一品种：自动清除回放截断点，展示完整序列
    await manager.setPrimaryMarket(makeTestSymbolSpec('000001'))
    expect(manager.replayCutoff()).toBeNull()
    expect(manager.getData()).toHaveLength(4)
  })
})
