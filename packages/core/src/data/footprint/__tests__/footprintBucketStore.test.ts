/** 足迹缓存：历史覆盖、实时不覆盖、内容去重与销毁。 */
import { describe, expect, it, vi } from 'vitest'
import type { FootprintBar, FootprintRange, FootprintSeries } from '../types.js'
import { FootprintBucketStore } from '../impl/footprintBucketStore.js'

/** 构造一个档位数据；数量与成交额使用稳定字符串，便于结构比较。 */
function bar(timestamp: number, bid = '1', ask = '2'): FootprintBar {
  return {
    timestamp,
    cells: [
      {
        tier: '100',
        price: '100',
        bid,
        ask,
        bidTurnover: bid,
        askTurnover: ask,
      },
    ],
  }
}

function series(bars: ReadonlyArray<FootprintBar>): FootprintSeries {
  return { rowSize: '1', bars }
}

type Fetch = (
  ranges: ReadonlyArray<FootprintRange>,
  signal: AbortSignal,
) => Promise<FootprintSeries>

/** 默认返回一根 bar；需要断言请求时使用返回的 mock。 */
function createStore(fetchImpl: Fetch = async () => series([bar(1000)])) {
  const fetch = vi.fn(fetchImpl)
  return { store: new FootprintBucketStore({ fetch }), fetch }
}

describe('FootprintBucketStore', () => {
  it('loads history, merges bars and marks coverage', async () => {
    const { store, fetch } = createStore(async () => series([bar(1000), bar(2000)]))
    await store.load(
      [
        { from: 1000, to: 2000 },
        { from: 2000, to: 3000 },
      ],
      true,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(store.snapshot.peek().bars.size).toBe(2)
    expect(store.has(1000)).toBe(true)
    expect(store.has(2000)).toBe(true)
    store.dispose()
  })

  it('marks every requested range covered even when the response omits an empty bar', async () => {
    const { store } = createStore(async () => series([bar(1000)]))
    await store.load(
      [
        { from: 1000, to: 2000 },
        { from: 2000, to: 3000 },
      ],
      true,
    )
    // 2000 没有成交时响应可以没有这根 bar；覆盖事实来自请求区间，不能退化成无限重试。
    expect(store.has(2000)).toBe(true)
    store.dispose()
  })

  it('refreshes without marking history coverage', async () => {
    const { store, fetch } = createStore()
    await store.load([{ from: 1000, to: 2000 }], false)
    expect(store.has(1000)).toBe(false)
    expect(store.snapshot.peek().bars.size).toBe(1)

    fetch.mockResolvedValueOnce(series([bar(1000, '3', '4')]))
    await store.load([{ from: 1000, to: 2000 }], false)
    expect(store.snapshot.peek().bars.get(1000)?.cells[0]?.bid).toBe('3')
    // 收盘后历史请求仍会重新取该 bar，因为实时刷新从未写入覆盖。
    expect(store.has(1000)).toBe(false)
    store.dispose()
  })

  it('does not publish when content is unchanged', async () => {
    const { store } = createStore()
    await store.load([{ from: 1000, to: 2000 }], false)
    const revision = store.snapshot.peek().revision
    await store.load([{ from: 1000, to: 2000 }], false)
    expect(store.snapshot.peek().revision).toBe(revision)
    store.dispose()
  })

  it('ignores loads after dispose', async () => {
    const { store, fetch } = createStore()
    store.dispose()
    await store.load([{ from: 1000, to: 2000 }], true)
    expect(fetch).not.toHaveBeenCalled()
  })
})
