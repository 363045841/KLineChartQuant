/** 警报服务：频率、冷却、过期、窗口裁剪、恢复与通知投递。 */
import { describe, expect, it, vi } from 'vitest'
import { createCalculationHub } from '../../../engine/calculation/index.js'
import { resolveBarsSelection } from '@/data/service/index.js'
import { makeSymbolSpec } from '../../../engine/data/__tests__/helpers/symbolSpecFixture.js'
import { createTestDefinitions } from '@/engine/indicators/__tests__/helpers/definitionsTestKit.js'
import {
  createAlertService,
  createMemoryAlertStore,
  type AlertDraft,
  type AlertFrequency,
  type AlertStore,
} from '../index.js'

const instrument = {
  ...makeSymbolSpec({ id: 'BTC', symbol: 'BTCUSDT', source: 'binance', period: '1', adjust: 'none' }).instrument,
  exchange: 'BINANCE',
}
const symbol = { instrument, period: '1', adjust: 'none' }
const identity = resolveBarsSelection(symbol, 'original')
const draft: AlertDraft = {
  editorKind: 'script',
  name: 'PriceCross',
  definitionId: 'PriceCross',
  inputs: {},
  instrument,
  period: '1',
  adjust: 'none',
  message: '{{message}}',
  channels: ['in-app'],
}

/** 构造独立注册表、计算中枢与内存存储的完整夹具。 */
async function setup(frequency: AlertFrequency, options: { maxLogs?: number } = {}) {
  const definitions = createTestDefinitions()
  definitions.register([{
    kind: 'descriptor',
    candidate: { key: draft.definitionId, origin: 'third-party', identity: 'native' },
    descriptor: {
      kind: 'alert', frequency, name: draft.definitionId, displayName: 'Price cross',
      category: 'sub', defaultPaneId: 'sub_alert', defaultInputs: { price: 100 },
    },
  }])
  const observed = vi.fn()
  const payloads = new Map<number, readonly number[]>()
  const definitionIdentity = {}
  const hub = createCalculationHub({
    resolveDefinition: (definitionId) => ({
      definitionId, identity: definitionIdentity, dependency: { kind: 'stateful' },
      compute(data, inputs) {
        observed(inputs, data.at(-1)?.close)
        const bar = data.at(-1)!
        return { series: undefined, alerts: (payloads.get(bar.close) ?? []).map((price) =>
          ({ barTime: bar.timestamp, price, message: String(price), open: bar.open, high: bar.high, low: bar.low, volume: bar.volume ?? 0, condition: 'cross', level: price })) }
      },
    }),
  })
  const store: AlertStore = createMemoryAlertStore({ maxLogs: options.maxLogs ?? 1000 })
  let clock = 1000
  const service = await createAlertService({
    hub,
    definitions,
    store,
    acquireBars: () => () => {},
    aggregation: () => 'original',
    clock: { now: () => clock },
    onError: vi.fn(),
  })
  let revision = 0
  /** 向指定序列推一根实时 bar；同一次 revision 携带的脚本事件按顺序触发。 */
  function pushOn(target: typeof identity, time: number, events: readonly number[], closed = false) {
    const close = ++revision
    payloads.set(close, events)
    hub.updateFeed({
      identity: target, dataRevision: revision, timestamps: [time],
      data: [{ timestamp: time, close, open: close, high: close, low: close }],
      change: { kind: 'reset', start: 0, revision },
      realtime: { barTime: time, time, closed },
    })
  }
  const push = (time: number, events: readonly number[], closed = false) =>
    pushOn(identity, time, events, closed)
  return {
    hub,
    store,
    service,
    observed,
    push,
    pushOn,
    advance: (by: number) => { clock += by },
  }
}

describe('alert rules', () => {
  it.each<{ frequency: AlertFrequency; expected: number[] }>([
    { frequency: 'once', expected: [1] },
    { frequency: 'per-bar', expected: [1, 5] },
    { frequency: 'per-bar-close', expected: [4] },
    { frequency: 'all', expected: [1, 2, 3, 4, 5] },
  ])('applies $frequency consistently across a batch, close and rollover', async ({ frequency, expected }) => {
    const { hub, service, push } = await setup(frequency)
    const delivered: number[] = []
    service.subscribeNotifications('in-app', (trigger) => delivered.push(trigger.price))
    try {
      service.create(draft)
      push(10, [1, 2])
      push(10, [3])
      push(10, [4], true)
      push(20, [5])
      await vi.waitFor(() => expect(delivered).toEqual(expected))
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(expected.length))
      expect(service.triggers.peek().map((trigger) => trigger.price)).toEqual(expected.slice().reverse())
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('renders the delivery template from the event and rule snapshot', async () => {
    const { hub, service, push } = await setup('once')
    try {
      service.create({
        ...draft,
        message:
          '{{ticker}} {{exchange}} {{interval}} {{condition}} {{level}} {{close}} {{volume}} {{message}}',
      })
      push(10, [42])
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(1))
      expect(service.triggers.peek()[0]?.message).toBe(
        'BTCUSDT BINANCE 1 cross 42.00 42.00 0.00 42',
      )
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('filters rules by bound series and projects them independently', async () => {    const { hub, service } = await setup('all')
    const otherInstrument = makeSymbolSpec({ id: 'ETH', symbol: 'ETHUSDT', source: 'binance', period: '1', adjust: 'none' }).instrument
    try {
      expect(() => service.create({ ...draft, editorKind: 'price-alert' })).toThrow('Invalid alert editor and script combination')
      const btc = service.create(draft)
      const eth = service.create({
        ...draft,
        name: 'PriceCross ETH',
        instrument: otherInstrument,
      })
      expect(service.list({ symbol })).toEqual([btc])
      expect(
        service.list({ symbol: { instrument: otherInstrument, period: '1', adjust: 'none' } }),
      ).toEqual([eth])
      expect(service.list()).toHaveLength(2)
      service.remove(btc.id)
      expect(service.list({ symbol })).toEqual([])
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('uses current defaults and cooldown and routes only to the selected channel', async () => {
    const { hub, service, observed, push, advance } = await setup('all')
    const inApp = vi.fn()
    const sound = vi.fn()
    try {
      service.subscribeNotifications('in-app', inApp)
      service.subscribeNotifications('sound', sound)
      service.create({ ...draft, channels: ['in-app'], cooldownMs: 50 })
      push(10, [1])
      await vi.waitFor(() => expect(inApp).toHaveBeenCalledTimes(1))
      advance(10)
      push(10, [2])
      expect(inApp).toHaveBeenCalledTimes(1)
      advance(100)
      push(10, [3])
      await vi.waitFor(() => expect(inApp).toHaveBeenCalledTimes(2))
      expect(sound).not.toHaveBeenCalled()
      expect(observed).toHaveBeenCalled()
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('keeps one global rolling window of triggers across rules', async () => {
    const otherInstrument = makeSymbolSpec({ id: 'ETH', symbol: 'ETHUSDT', source: 'binance', period: '1', adjust: 'none' }).instrument
    const ethIdentity = resolveBarsSelection({ instrument: otherInstrument, period: '1', adjust: 'none' }, 'original')
    const { hub, service, pushOn } = await setup('all', { maxLogs: 3 })
    try {
      service.create(draft)
      service.create({ ...draft, name: 'PriceCross ETH', instrument: otherInstrument })
      pushOn(identity, 10, [1])
      pushOn(ethIdentity, 10, [2])
      pushOn(identity, 20, [3])
      pushOn(ethIdentity, 20, [4])
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(3))
      expect(service.triggers.peek().map((trigger) => trigger.price)).toEqual([4, 3, 2])
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('clears history per rule and keeps the remaining window', async () => {
    const otherInstrument = makeSymbolSpec({ id: 'ETH', symbol: 'ETHUSDT', source: 'binance', period: '1', adjust: 'none' }).instrument
    const ethIdentity = resolveBarsSelection({ instrument: otherInstrument, period: '1', adjust: 'none' }, 'original')
    const { hub, service, pushOn } = await setup('all')
    try {
      const btc = service.create(draft)
      const eth = service.create({ ...draft, name: 'PriceCross ETH', instrument: otherInstrument })
      pushOn(identity, 10, [1])
      pushOn(ethIdentity, 10, [2])
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(2))
      service.clearHistory(btc.id)
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(1))
      expect(service.triggers.peek()[0]?.ruleId).toBe(eth.id)
      service.clearHistory()
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(0))
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('restores triggers and terminal state from the store', async () => {
    const store = createMemoryAlertStore({ maxLogs: 1000 })
    const definitions = createTestDefinitions()
    definitions.register([{
      kind: 'descriptor',
      candidate: { key: draft.definitionId, origin: 'third-party', identity: 'native' },
      descriptor: {
        kind: 'alert', frequency: 'once', name: draft.definitionId, displayName: 'Price cross',
        category: 'sub', defaultPaneId: 'sub_alert', defaultInputs: {},
      },
    }])
    const hub = createCalculationHub({ resolveDefinition: () => undefined })
    await store.rules.put({
      ...draft,
      id: 'rule',
      enabled: true,
      createdAt: 0,
    })
    await store.triggers.append({
      ruleId: 'rule', triggeredAt: 500, barTime: 100, ticker: 'BTCUSDT', period: '1', price: 1, message: 'fired',
    })
    const service = await createAlertService({
      hub,
      definitions,
      store,
      acquireBars: () => () => {},
      aggregation: () => 'original',
      clock: { now: () => 1000 },
      onError: vi.fn(),
    })
    try {
      expect(service.triggers.peek()).toHaveLength(1)
      expect(service.list({ status: 'triggered' })).toHaveLength(1)
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })

  it('keeps the per-bar dedupe after a restart', async () => {
    const store = createMemoryAlertStore({ maxLogs: 1000 })
    const definitions = createTestDefinitions()
    definitions.register([{
      kind: 'descriptor',
      candidate: { key: draft.definitionId, origin: 'third-party', identity: 'native' },
      descriptor: {
        kind: 'alert', frequency: 'per-bar', name: draft.definitionId, displayName: 'Price cross',
        category: 'sub', defaultPaneId: 'sub_alert', defaultInputs: {},
      },
    }])
    const definitionIdentity = {}
    const hub = createCalculationHub({
      resolveDefinition: (definitionId) => ({
        definitionId, identity: definitionIdentity, dependency: { kind: 'stateful' },
        compute(data) {
          const bar = data.at(-1)!
          return { series: undefined, alerts: [{ barTime: bar.timestamp, price: bar.close, message: 'x', open: bar.open, high: bar.high, low: bar.low, volume: bar.volume ?? 0 }] }
        },
      }),
    })
    await store.rules.put({ ...draft, id: 'rule', enabled: true, createdAt: 0 })
    await store.triggers.append({
      ruleId: 'rule', triggeredAt: 500, barTime: 100, ticker: 'BTCUSDT', period: '1', price: 1, message: 'fired',
    })
    const service = await createAlertService({
      hub,
      definitions,
      store,
      acquireBars: () => () => {},
      aggregation: () => 'original',
      clock: { now: () => 1000 },
      onError: vi.fn(),
    })
    const push = (revision: number, timestamp: number) =>
      hub.updateFeed({
        identity, dataRevision: revision, timestamps: [timestamp],
        data: [{ timestamp, close: 1, open: 1, high: 1, low: 1 }],
        change: { kind: 'reset', start: 0, revision },
        realtime: { barTime: timestamp, time: timestamp, closed: false },
      })
    try {
      // 恢复出的最近一根 bar 已经触发过，同 bar 不再追加。
      push(1, 100)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(service.triggers.peek()).toHaveLength(1)
      // 新的一根 bar 正常触发。
      push(2, 200)
      await vi.waitFor(() => expect(service.triggers.peek()).toHaveLength(2))
    } finally {
      await service.dispose()
      hub.dispose()
    }
  })
})
