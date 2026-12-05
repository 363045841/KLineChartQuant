/** 端到端：内置脚本 → Worker → 计算中枢 → 警报实例、投影与通知。 */
import { readFileSync } from 'node:fs'
import { systemClock } from '@363045841yyt/klinechart-core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createDefinitionRegistry,
  createMarketRuntime,
  resolveBarsSelection,
} from '@363045841yyt/klinechart-core'
import { createBuiltinMarketDataContext } from '@363045841yyt/klinechart-core/market-data/sources'
import {
  createAlertService,
  createMemoryAlertStore,
} from '@363045841yyt/klinechart-core'
import { createScriptService } from '../impl/createScriptService.js'
import { makeSymbolSpec } from '../../../../core/src/engine/data/__tests__/helpers/symbolSpecFixture.js'
import { testScriptPool } from './helpers/scriptTestPool.js'

const SOURCE = readFileSync(new URL('../../../../script/scripts/price-alert.ts', import.meta.url), 'utf8')

const SYMBOL = makeSymbolSpec({
  id: 'BTC',
  symbol: 'BTCUSDT',
  source: 'test',
  period: '1',
  adjust: 'none',
})
const IDENTITY = resolveBarsSelection(SYMBOL, 'original')

afterEach(() => vi.unstubAllGlobals())

describe('alert pipeline', () => {
  it('executes independent instances and projects only active rule prices', async () => {
    vi.stubGlobal('Worker', undefined)
    const definitions = createDefinitionRegistry()
    const market = createBuiltinMarketDataContext({
      // 警报链路用例只驱动价格帧，不建立真实连接。
      fetchImpl: (input, init) => globalThis.fetch(input, init),
      openEventStream: () => {
        throw new Error('Alert pipeline test does not open event streams')
      },
    })
    const runtime = createMarketRuntime({ clock: systemClock, market, definitions })
    const service = await createScriptService([], {
      definitions,
      persistence: { load: async () => null, save: async () => true },
      builtinSources: [SOURCE],
      createWorkerPool: testScriptPool,
    })
    // 运行时是唯一所有者：警报与图表都只是它的消费者。
    const hub = runtime.calculation
    const alerts = await createAlertService({
      hub,
      definitions,
      store: createMemoryAlertStore({ maxLogs: 1000 }),
      acquireBars: () => () => {},
      aggregation: () => 'original',
      clock: systemClock,
      onError: (error) => {
        throw error
      },
    })
    try {
      const draft = {
        editorKind: 'price-alert' as const,
        definitionId: 'PriceAlert',
        inputs: { price: 100 },
        instrument: SYMBOL.instrument,
        period: '1',
        adjust: 'none',
        message: '{{message}}',
        channels: ['in-app'] as const,
      }
      const once = alerts.create({ ...draft, name: '上穿 100' })
      const close = alerts.create({ ...draft, name: '收盘上穿 100', frequency: 'per-bar-close' })
      const channel = alerts.create({
        ...draft, name: '离开通道', frequency: 'per-bar',
        inputs: { kind: 'channel', channelCondition: '离开通道' },
      })
      const prices = (ruleId: string) => alerts.lines.peek().filter((line) => line.ruleId === ruleId).map((line) => line.price)
      let revision = 0
      // 收盘可以在下一根形成后到达，脚本必须在已收盘的对应 bar 上比较。
      const push = (closes: readonly number[], barTime?: number, closed = false) => {
        const data = closes.map((value, index) => ({
          timestamp: index + 1, open: value, high: value, low: value, close: value,
        }))
        const id = ++revision
        hub.updateFeed({
          identity: IDENTITY, dataRevision: id, data, timestamps: data.map((bar) => bar.timestamp),
          change: { kind: 'reset', start: 0, revision: id },
          realtime: barTime === undefined ? undefined : { barTime, time: id, closed },
        })
      }
      push([99, 99])
      await vi.waitFor(() => expect(alerts.lines.peek()).toHaveLength(4))
      expect(prices(channel.id)).toEqual([105, 95])
      expect(alerts.lines.peek().filter((line) => line.ruleId === channel.id).map((line) => line.alertInput)).toMatchObject([
        { input: 'upper', basePrice: 0, pricePerUnit: 1, minExclusive: 95, value: 105, step: 0.01 },
        { input: 'lower', basePrice: 0, pricePerUnit: 1, maxExclusive: 105, value: 95, step: 0.01 },
      ])
      expect(alerts.triggers.peek()).toEqual([])

      push([99, 101], 2)
      await vi.waitFor(() => expect(alerts.triggers.peek().map((trigger) => trigger.ruleId)).toEqual([once.id]))
      expect(prices(once.id)).toEqual([])
      expect(alerts.list({ status: 'triggered' }).map((rule) => rule.id)).toEqual([once.id])
      expect(alerts.get(once.id)?.completedAt).toBeDefined()

      push([99, 101, 97], 2, true)
      await vi.waitFor(() => expect(alerts.triggers.peek()[0]).toMatchObject({ ruleId: close.id, barTime: 2, price: 101 }))
      alerts.setEnabled(close.id, false)
      alerts.remove(channel.id)
      expect(alerts.lines.peek()).toEqual([])
      expect(alerts.list().map((rule) => rule.id)).toEqual([once.id, close.id])
    } finally {
      await alerts.dispose()
      runtime.dispose()
      market.dispose()
      service.dispose()
    }
  })
})
