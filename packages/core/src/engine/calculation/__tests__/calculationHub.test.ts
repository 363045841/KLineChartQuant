/**
 * 计算中枢：去重、latest-wins、修订校验、版本身份复用与预览缓存。
 */
import { describe, expect, it, vi } from 'vitest'
import { type BarsSelection, seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import type { KLineData } from '@/foundation/types/price.js'
import { isClosedSnapshot } from '../impl/createCalculationHub.js'
import {
  type CalculationCommit,
  type CalculationDefinition,
  type CalculationHub,
  type CalculationRequest,
  createCalculationHub,
  type FeedKey,
  type FeedSnapshot,
} from '../index.js'

const IDENTITY: BarsSelection = {
  kind: 'bars',
  source: 'test',
  instrumentKey: 'TEST',
  period: '1',
  adjustment: 'none',
  barAggregation: 'original',
}
const FEED: FeedKey = seriesSelectionKey(IDENTITY)

const BARS: readonly KLineData[] = [
  { timestamp: 1, open: 1, high: 2, low: 1, close: 2, volume: 10 },
  { timestamp: 2, open: 2, high: 3, low: 2, close: 3, volume: 20 },
]

/** 一份行情快照；只改修订号时数据保持不变。 */
function feed(dataRevision: number): FeedSnapshot {
  return {
    identity: IDENTITY,
    dataRevision,
    timestamps: BARS.map((bar) => bar.timestamp),
    data: BARS,
    change: { kind: 'reset', start: 0, revision: dataRevision },
  }
}

/** 单请求计划；请求键固定为 ma。 */
function plan(key = 'ma'): { feed: FeedKey; requests: readonly CalculationRequest[] } {
  return {
    feed: FEED,
    requests: [{ key, definitionId: 'ma', inputs: {} }],
  }
}

/** 构造一份计算定义；identity 显式表达“同一版本”，包装对象可以每次新建。 */
function definition(
  compute: CalculationDefinition['compute'],
  options: Pick<CalculationDefinition, 'identity' | 'createCompute'> & { definitionId?: string },
): CalculationDefinition {
  return {
    definitionId: options.definitionId ?? 'ma',
    identity: options.identity,
    compute,
    ...(options.createCompute === undefined ? {} : { createCompute: options.createCompute }),
  }
}

/** 创建可手动完成的 Promise，用于观察并发与排队。 */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/** 收集消费者提交，便于断言提交次数与版本。 */
function collect() {
  const commits: CalculationCommit[] = []
  return {
    commits,
    handlers: {
      onCommit(commit: CalculationCommit) {
        commits.push(commit)
      },
    },
  }
}

describe('isClosedSnapshot', () => {
  it.each([
    { name: '缺省 realtime 视为收线帧', realtime: undefined, closed: true },
    {
      name: 'forming realtime 不是收线帧',
      realtime: { barTime: 1, time: 1, closed: false },
      closed: false,
    },
    {
      name: 'closed realtime 是收线帧',
      realtime: { barTime: 1, time: 1, closed: true },
      closed: true,
    },
  ])('$name', ({ realtime, closed }) => {
    const snapshot: FeedSnapshot = realtime === undefined ? feed(1) : { ...feed(1), realtime }
    expect(isClosedSnapshot(snapshot)).toBe(closed)
  })
})

describe('calculation hub', () => {
  it('shares one calculation between consumers with the same identity', async () => {
    let calls = 0
    const identity = {}
    const hub: CalculationHub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            calls++
            return { series: calls }
          },
          { identity },
        ),
    })
    const first = collect()
    const second = collect()
    const a = hub.createClient('a', first.handlers)
    const b = hub.createClient('b', second.handlers)
    hub.updateFeed(feed(1))
    a.setPlan([plan()])
    b.setPlan([plan()])

    await vi.waitFor(() => {
      expect(first.commits).toHaveLength(1)
      expect(second.commits).toHaveLength(1)
    })
    expect(calls).toBe(1)
    expect(first.commits[0]!.results.get('ma')?.series).toBe(1)
    expect(second.commits[0]!.results.get('ma')?.series).toBe(1)
    hub.dispose()
  })

  it('reuses the calculator while identity is unchanged, even when the wrapper is recreated', async () => {
    let sequence = 0
    const createDispose = vi.fn()
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(async () => ({ series: 0 }), {
          identity,
          createCompute: () =>
            Object.assign(async () => ({ series: ++sequence }), {
              dispose: createDispose,
            }),
        }),
    })
    const sink = collect()
    const client = hub.createClient('sink', sink.handlers)
    client.setPlan([plan()])

    hub.updateFeed(feed(1))
    await vi.waitFor(() => expect(sink.commits.at(-1)?.results.get('ma')?.series).toBe(1))
    hub.updateFeed(feed(2))
    await vi.waitFor(() => expect(sink.commits.at(-1)?.results.get('ma')?.series).toBe(2))

    expect(createDispose).not.toHaveBeenCalled()
    hub.dispose()
    expect(createDispose).toHaveBeenCalledOnce()
  })

  it('rebuilds and disposes the calculator when identity changes', async () => {
    const firstDispose = vi.fn()
    let identity: object = {}
    let current = definition(async () => ({ series: 'first' }), {
      identity,
      createCompute: () =>
        Object.assign(async () => ({ series: 'first' }), { dispose: firstDispose }),
    })
    const hub = createCalculationHub({ resolveDefinition: () => current })
    const sink = collect()
    const client = hub.createClient('sink', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => {
      expect(sink.commits.at(-1)?.results.get('ma')?.series).toBe('first')
    })

    identity = {}
    current = definition(async () => ({ series: 'second' }), { identity })
    hub.updateFeed(feed(2))
    await vi.waitFor(() => {
      expect(sink.commits.at(-1)?.results.get('ma')?.series).toBe('second')
    })
    expect(firstDispose).toHaveBeenCalledOnce()
    hub.dispose()
  })

  it('commits every feed revision even when the plan has no requests', async () => {
    const hub = createCalculationHub({ resolveDefinition: () => undefined })
    const sink = collect()
    const client = hub.createClient('sink', sink.handlers)
    client.setPlan([{ feed: FEED, requests: [] }])

    hub.updateFeed(feed(1))
    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))
    hub.updateFeed(feed(2))
    await vi.waitFor(() => expect(sink.commits).toHaveLength(2))

    expect(sink.commits.map((commit) => commit.dataRevision)).toEqual([1, 2])
    expect(sink.commits[1]!.results.size).toBe(0)
    hub.dispose()
  })

  it('commits the finished revision before running the queued one, then catches up', async () => {
    const gate = deferred<{ series: number }>()
    let startRevision = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            startRevision = 1
            return gate.promise
          },
          { identity },
        ),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(startRevision).toBe(1))

    hub.updateFeed(feed(2))
    gate.resolve({ series: 1 })

    await vi.waitFor(() => expect(sink.commits.at(-1)?.dataRevision).toBe(2))
    // 落后一版先提交，再补一版追平；提交序号只前进，不回头。
    expect(sink.commits.map((commit) => commit.dataRevision)).toEqual([1, 2])
    hub.dispose()
  })

  it('keeps committing while revisions keep arriving instead of starving', async () => {
    const gates = [
      deferred<{ series: number }>(),
      deferred<{ series: number }>(),
      deferred<{ series: number }>(),
    ]
    let started = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(async () => gates[Math.min(started++, 2)]!.promise, { identity }),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(started).toBe(1))

    // 计算期间行情推进两版：旧实现会一直排队重算、永远不提交。
    hub.updateFeed(feed(2))
    hub.updateFeed(feed(3))
    gates[0]!.resolve({ series: 1 })

    await vi.waitFor(() => expect(sink.commits.length).toBeGreaterThanOrEqual(1))
    expect(sink.commits[0]!.dataRevision).toBeLessThan(3)

    gates[1]!.resolve({ series: 2 })
    gates[2]!.resolve({ series: 3 })
    await vi.waitFor(() => expect(sink.commits.at(-1)?.dataRevision).toBe(3))

    const revisions = sink.commits.map((commit) => commit.dataRevision)
    expect(revisions).toEqual([...revisions].sort((left, right) => left - right))
    hub.dispose()
  })

  it('keeps every queued revision when a consumer needs each result', async () => {
    const gates = Array.from({ length: 12 }, () => deferred<{ series: number }>())
    let started = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(async () => gates[Math.min(started++, gates.length - 1)]!.promise, { identity }),
    })
    const revisions: number[] = []
    const client = hub.createClient('alert', {
      onResult: (_feed, result) => {
        revisions.push(result.dataRevision)
      },
    })
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(started).toBe(1))

    // 计算期间行情连续推进：警报需要逐次结果，队列上限不能裁掉中间版本。
    for (let revision = 2; revision <= gates.length; revision += 1) hub.updateFeed(feed(revision))
    for (const gate of gates) gate.resolve({ series: 1 })

    await vi.waitFor(() => expect(revisions).toHaveLength(gates.length))
    expect(revisions).toEqual([...revisions].sort((left, right) => left - right))
    hub.dispose()
  })

  it('reports the feed as busy only while a calculation is in flight', async () => {
    const gate = deferred<{ series: number }>()
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () => definition(async () => gate.promise, { identity }),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])

    await vi.waitFor(() => expect(hub.busy(FEED)).toBe(true))
    gate.resolve({ series: 1 })
    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))
    expect(hub.busy(FEED)).toBe(false)
    hub.dispose()
  })

  it('records how long the last calculation took', async () => {
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            await new Promise((resolve) => setTimeout(resolve, 20))
            return { series: 1 }
          },
          { identity },
        ),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    expect(hub.cost(FEED)).toBeUndefined()
    hub.updateFeed(feed(1))
    client.setPlan([plan()])

    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))
    expect(hub.cost(FEED)).toBeGreaterThanOrEqual(10)
    hub.dispose()
  })

  it('does not recompute an unchanged revision and recomputes after definition invalidation', async () => {
    let calls = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            calls++
            return { series: calls }
          },
          { identity },
        ),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))
    const before = sink.commits.length
    hub.updateFeed(feed(1))
    await Promise.resolve()
    expect(sink.commits.length).toBe(before)
    expect(calls).toBe(1)

    hub.invalidateDefinitions(['ma'])
    await vi.waitFor(() => expect(sink.commits.at(-1)?.results.get('ma')?.series).toBe(2))
    expect(calls).toBe(2)
    hub.dispose()
  })

  it('carries alert events in the result', async () => {
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => ({
            series: 0,
            alerts: [{ message: 'cross', barTime: 1, price: 2, open: 2, high: 2, low: 2, volume: 0 }],
          }),
          { identity },
        ),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])

    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))
    const result = sink.commits[0]!.results.get('ma')!
    expect(result.alerts).toHaveLength(1)
    hub.dispose()
  })

  it('drops results and recomputes after the feed is removed', async () => {
    let calls = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            calls++
            return { series: calls }
          },
          { identity },
        ),
    })
    const sink = collect()
    const client = hub.createClient('a', sink.handlers)
    hub.updateFeed(feed(1))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(sink.commits).toHaveLength(1))

    hub.removeFeed(FEED)
    const before = sink.commits.length
    hub.updateFeed(feed(2))
    client.setPlan([plan()])
    await vi.waitFor(() => expect(sink.commits.at(-1)?.dataRevision).toBe(2))
    expect(sink.commits.length).toBeGreaterThan(before)
    expect(calls).toBe(2)
    hub.dispose()
  })

  it('returns cached preview results without joining a consumer plan', async () => {
    let calls = 0
    const identity = {}
    const hub = createCalculationHub({
      resolveDefinition: () =>
        definition(
          async () => {
            calls++
            return { series: calls }
          },
          { identity },
        ),
    })
    hub.updateFeed(feed(1))
    const request: CalculationRequest = {
      key: 'ma',
      definitionId: 'ma',
      inputs: {},
    }
    const signal = new AbortController().signal
    const first = await hub.submit(FEED, request, signal)
    const second = await hub.submit(FEED, request, signal)
    expect(first.series).toBe(1)
    expect(second.series).toBe(1)
    expect(calls).toBe(1)
    hub.dispose()
  })
})
