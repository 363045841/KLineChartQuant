/** 用真实 IndexedDB 事务验证移交回滚、并发竞争和源窗口的过期操作。 */
import 'fake-indexeddb/auto'
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useWorkspaceTabs } from '../impl/useWorkspaceTabs.js'
import { openWorkspaceTabsStore } from '../impl/workspace-tabs-store.js'
import { workspaceTabsDatabase } from '../impl/workspaceTabsDatabase.js'

/** 以旧库版本写入原始存档。 */
function seedLegacyTabs(record: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(workspaceTabsDatabase.name, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('workspaces')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction('workspaces', 'readwrite')
      transaction.objectStore('workspaces').put(record, 'workspace:legacy')
      transaction.oncomplete = () => {
        database.close()
        resolve()
      }
      transaction.onerror = () => reject(transaction.error)
    }
  })
}

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('页面重新挂载后恢复排序与活动项，标签标题不会写入存档', async () => {
  const tabs = useWorkspaceTabs('web')
  await tabs.restore(null)
  const first = tabs.activeTabId.value
  tabs.present(first, { title: 'BTCUSDT' })
  expect(tabs.tabs.value[0]?.title).toBe('BTCUSDT')
  await tabs.createTab()
  const second = tabs.activeTabId.value
  await tabs.moveTab(second, first, 'before')
  await tabs.dispose()
  const restored = useWorkspaceTabs('web')
  await restored.restore(null)
  expect(restored.tabs.value.map((tab) => tab.id)).toEqual([second, first])
  expect(restored.activeTabId.value).toBe(second)
  expect(restored.tabs.value[1]).toEqual({ id: first })
  await restored.removeTab(second)
  await restored.removeTab(first)
  expect(restored.tabs.value.map((tab) => tab.id)).toEqual([first])
  expect(restored.activeTabId.value).toBe(first)
})

it('缺少品种分类的旧标签可创建和切换，失效的活动项等待用户选择', async () => {
  const spec = { instrument: { id: 'OANDA:XAUUSD', source: 'tradingview', symbol: 'XAUUSD' }, period: 'daily' }
  const record = { tabs: [{ id: 'legacy-tab', spec }], activeTabId: 'missing' }
  await seedLegacyTabs(record)
  const store = openWorkspaceTabsStore('legacy')
  const tabs = useWorkspaceTabs('legacy')
  try {
    await tabs.restore(null)
    expect(tabs.needsTabSelection.value).toBe(true)
    expect(await store.load()).toEqual(record)
    await tabs.createTab()
    await tabs.activate('legacy-tab')
    expect(tabs.activeTabId.value).toBe('legacy-tab')
    expect(tabs.tabs.value[0]?.spec).toEqual(spec)
  } finally {
    await tabs.dispose()
    await store.dispose()
  }
})

it('存档损坏时显示错误且不写入默认标签', async () => {
  await seedLegacyTabs({ tabs: [{ id: 'dup' }, { id: 'dup' }], activeTabId: 'dup' })
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  const tabs = useWorkspaceTabs('legacy')
  try {
    await expect(tabs.restore(null)).rejects.toThrow('工作区存档格式无效')
    expect(tabs.error.value).toContain('已保留原记录')
    expect(tabs.ready.value).toBe(false)
    expect(put).not.toHaveBeenCalled()
  } finally {
    await tabs.dispose()
  }
})

/** 源、目标都走真实初始化入口，源工作区特意只有一个标签以覆盖空记录语义。 */
async function setup() {
  const source = useWorkspaceTabs('source')
  const target = useWorkspaceTabs('target')
  await source.restore([{ id: 'moved', spec: null }])
  await target.restore([{ id: 'target-tab', spec: null }])
  return { source, target }
}

it('初始化后即可接管，迟到的标题不会写回存档，目标新建不会覆盖接管结果', async () => {
  const { source, target } = await setup()
  source.present('moved', { title: 'SOLUSDT' })
  const adopted = target.adopt('source', 'moved')
  const created = target.createTab()
  expect(await adopted).toEqual({ adopted: true, sourceEmptied: true })
  await created
  await source.reload()
  source.present('moved', { title: 'BTCUSDT' })
  expect(source.tabs.value).toEqual([])
  await target.reload()
  expect(target.tabs.value).toHaveLength(3)
  expect(target.tabs.value.find((tab) => tab.id === 'moved')?.title).toBeUndefined()
  expect(await openWorkspaceTabsStore('source').load()).toEqual({ tabs: [], activeTabId: '' })
  const reopened = useWorkspaceTabs('source')
  await reopened.restore(null)
  expect(reopened.tabs.value).toEqual([])
})

it('目标写入失败会回滚已经写入的源端，内存保持原样，后续重试可以成功', async () => {
  const { source, target } = await setup()
  const original = IDBObjectStore.prototype.put
  const failure = new DOMException('Disk full', 'QuotaExceededError')
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore,
    value,
    key,
  ) {
    if (key === 'workspace:target') throw failure
    return original.call(this, value, key)
  })
  await expect(target.adopt('source', 'moved')).rejects.toBe(failure)
  expect(target.error.value).toBe('Disk full')
  expect(source.tabs.value.map((tab) => tab.id)).toEqual(['moved'])
  expect(target.tabs.value.map((tab) => tab.id)).toEqual(['target-tab'])
  expect((await openWorkspaceTabsStore('source').load())?.tabs.map((tab) => tab.id)).toEqual([
    'moved',
  ])
  put.mockRestore()
  expect(await target.adopt('source', 'moved')).toEqual({ adopted: true, sourceEmptied: true })
  expect(target.error.value).toBe('')
})

it('两个目标竞争同一标签只能有一个成功，持久化中只存在一份标签', async () => {
  const { target } = await setup()
  const other = useWorkspaceTabs('other')
  await other.restore([{ id: 'other-tab', spec: null }])
  const results = await Promise.all([
    target.adopt('source', 'moved'),
    other.adopt('source', 'moved'),
  ])
  expect(results.filter((result) => result.adopted)).toHaveLength(1)
  const snapshots = await Promise.all(
    ['source', 'target', 'other'].map((id) => openWorkspaceTabsStore(id).load()),
  )
  expect(
    snapshots.flatMap((snapshot) => snapshot?.tabs ?? []).filter((tab) => tab.id === 'moved'),
  ).toHaveLength(1)
})

it('源工作区保留其他标签时同步活动身份，目标按落点插入并切换到移交标签', async () => {
  const source = useWorkspaceTabs('source')
  const target = useWorkspaceTabs('target')
  await source.restore([
    { id: 'stay', spec: null },
    { id: 'moved', spec: null },
  ])
  await source.activate('moved')
  await target.restore([{ id: 'target-tab', spec: null }])
  expect(await target.adopt('source', 'moved', { id: 'target-tab', placement: 'before' })).toEqual({
    adopted: true,
    sourceEmptied: false,
  })
  await source.reload()
  expect(source.tabs.value.map((tab) => tab.id)).toEqual(['stay'])
  expect(source.activeTabId.value).toBe('stay')
  expect(target.tabs.value.map((tab) => tab.id)).toEqual(['moved', 'target-tab'])
  expect(target.activeTabId.value).toBe('moved')
})
