/** 浏览器警报存储：规则按 id、触发按自增主键，追加与裁剪同一事务。 */
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import { alertDatabase, ALERT_RULES_STORE, ALERT_TRIGGERS_STORE } from '../impl/alertDatabase.js'
import { openBrowserAlertStore } from '../impl/indexedDbStore.js'
import type { AlertRule, AlertTriggerDraft } from '../types.js'

const instrument: InstrumentDescriptor = {
  id: 'binance:spot:BTCUSDT',
  source: 'binance',
  symbol: 'BTCUSDT',
  name: 'BTC / USDT',
  instrumentType: 'crypto',
  exchange: 'BINANCE',
  capabilities: { bars: { periods: ['1'], adjustments: ['none'] }, tradingCalendar: false, timeShare: false },
}

const rule: AlertRule = {
  editorKind: 'price-alert',
  id: 'rule',
  name: 'Rule',
  definitionId: 'script',
  inputs: {},
  instrument,
  period: '1',
  adjust: 'none',
  message: '{{message}}',
  channels: ['in-app'],
  enabled: true,
  createdAt: 1,
}

function trigger(price: number, ruleId = 'rule'): AlertTriggerDraft {
  return {
    ruleId,
    triggeredAt: price,
    barTime: price,
    ticker: 'BTCUSDT',
    period: '1',
    price,
    message: String(price),
  }
}

/** 删除测试库，确保用例之间没有持久化状态。 */
function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(alertDatabase.name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Test database deletion was blocked'))
  })
}

/** 以旧库版本 2 写入规则与触发记录，模拟升级前的浏览器数据。 */
function seedLegacyDatabase(value: AlertRule, draft: AlertTriggerDraft): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(alertDatabase.name, 2)
    request.onupgradeneeded = () => {
      const database = request.result
      database.createObjectStore(ALERT_RULES_STORE.name, { keyPath: 'id' })
      database.createObjectStore(ALERT_TRIGGERS_STORE.name, { autoIncrement: true })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction(
        [ALERT_RULES_STORE.name, ALERT_TRIGGERS_STORE.name],
        'readwrite',
      )
      transaction.objectStore(ALERT_RULES_STORE.name).put(value)
      transaction.objectStore(ALERT_TRIGGERS_STORE.name).add(draft)
      transaction.oncomplete = () => {
        database.close()
        resolve()
      }
      transaction.onerror = () => reject(transaction.error)
    }
  })
}

beforeEach(deleteDatabase)

describe('browser alert store', () => {
  it('keeps rules by id and returns them in creation order', async () => {
    const store = openBrowserAlertStore({ maxLogs: 5 })
    try {
      await store.rules.put(rule)
      await store.rules.put({ ...rule, id: 'rule-2', name: 'Second', createdAt: 2 })
      expect((await store.rules.list()).map((item) => item.id)).toEqual(['rule', 'rule-2'])
      await store.rules.remove('rule')
      expect((await store.rules.list()).map((item) => item.id)).toEqual(['rule-2'])
    } finally {
      await store.dispose()
    }
  })

  it('keeps once completion after its trigger is trimmed from the global window', async () => {
    const store = openBrowserAlertStore({ maxLogs: 2 })
    try {
      await store.rules.put(rule)
      const completed: AlertRule = { ...rule, frequency: 'once', completedAt: 1 }
      const first = await store.triggers.append(trigger(1), completed)
      const second = await store.triggers.append(trigger(2))
      const third = await store.triggers.append(trigger(3))
      expect([first.trigger.id, second.trigger.id, third.trigger.id]).toEqual([1, 2, 3])
      expect(third.triggers.map((item) => item.price)).toEqual([3, 2])
      expect((await store.triggers.list()).map((item) => item.price)).toEqual([3, 2])
      expect(await store.rules.list()).toEqual([completed])
    } finally {
      await store.dispose()
    }
  })

  it('clears one rule without dropping other rules', async () => {
    const store = openBrowserAlertStore({ maxLogs: 5 })
    try {
      await store.triggers.append(trigger(1, 'a'))
      await store.triggers.append(trigger(2, 'b'))
      const remaining = await store.triggers.clear('a')
      expect(remaining.map((item) => item.ruleId)).toEqual(['b'])
      expect(await store.triggers.clear()).toEqual([])
    } finally {
      await store.dispose()
    }
  })

  it('migrates legacy period values when opening an old database', async () => {
    await seedLegacyDatabase({ ...rule, period: 'daily' }, { ...trigger(1), period: 'daily' })
    const store = openBrowserAlertStore({ maxLogs: 5 })
    try {
      expect((await store.rules.list())[0]?.period).toBe('D')
      expect((await store.triggers.list())[0]?.period).toBe('D')
    } finally {
      await store.dispose()
    }
  })
})
