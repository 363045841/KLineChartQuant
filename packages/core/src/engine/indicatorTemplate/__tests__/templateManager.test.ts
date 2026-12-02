// 使用真实 Kernel 与 IndexedDB 替身验证指标模板的保存、覆盖、应用与列表一致性。
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { makeSymbolSpec } from '@/engine/data/__tests__/helpers/symbolSpecFixture'
import { createTestDefinitions } from '@/engine/indicators/__tests__/helpers/definitionsTestKit.js'
import { registerPlotIndicatorFixture } from '@/engine/indicators/__tests__/helpers/plotIndicatorTestKit.js'
import type { DefinitionRegistry } from '@/engine/indicators/registry/index.js'
import { createDatabaseDriver } from '@/foundation/persistence/index.js'
import { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import { createTestChartStateKernel } from '../../state/__tests__/helpers/createTestChartStateKernel.js'
import {
  INDICATOR_TEMPLATE_ARCHIVE_KEY,
  INDICATOR_TEMPLATE_STORE,
  indicatorTemplateDatabase,
} from '../impl/indicatorTemplateDatabase.js'
import { extractTemplate, selectTemplateIndicators } from '../impl/templateExtract.js'
import { IndicatorTemplateManager } from '../impl/templateManager.js'
import type { TemplateWorkspaces } from '../types.js'

/** 本用例独立的定义注册表。 */
let definitions: DefinitionRegistry

/** 每个用例使用独立数据库与注册表，避免归档与定义相互污染。 */
beforeEach(async () => {
  definitions = createTestDefinitions()
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(indicatorTemplateDatabase.name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
})

/** 注册一个只用于摘要断言的原生指标定义；title 用于验证摘要取 name 而不是可本地化标题。 */
function registerTestIndicator(displayName: string, title?: string): string {
  definitions.register([
    {
      kind: 'descriptor',
      candidate: { key: displayName, origin: 'third-party', identity: 'native' },
      descriptor: {
        kind: 'indicator',
        name: displayName,
        ...(title === undefined ? {} : { title }),
        displayName,
        category: 'sub',
        defaultPaneId: `pane-${displayName}`,
        defaultInputs: {},
      },
    },
  ])
  return displayName
}

/** 以生产 Kernel 捕获与应用方法构造领域管理器。 */
function createManager() {
  const kernel = createTestChartStateKernel({ initialSettings: { theme: 'light' }, definitions })
  let applied: TemplateWorkspaces | null = null
  const manager = new IndicatorTemplateManager({
    extractIndicators: () => extractTemplate(kernel.snapshotViewWorkspaces()),
    applyIndicators: (workspaces) => {
      applied = workspaces
      kernel.applyIndicatorTemplate(workspaces)
    },
    userIndicatorConfigurations: kernel.indicator.readonly.configurations,
    definitions,
  })
  return { kernel, manager, appliedSnapshot: () => applied }
}

/**
 * 在 K 线视图加入一个副图指标，返回窗格身份。
 *
 * @remarks
 * 用 `upsertSub` 而不是 `addSub`：前者的入参形状在两条基线一致，
 * 用例不必为了内核 API 的名字差异改动断言本身。
 */
function addSubIndicator(
  kernel: ReturnType<typeof createTestChartStateKernel>,
  indicatorId: string,
  params: Record<string, number> = {},
): string {
  const paneId = `pane-${indicatorId}`
  kernel.indicator.actions.addInstance({
    instanceId: `instance-${indicatorId}`,
    indicatorId,
    paneId,
    params,
  })
  return paneId
}

it('归档提交后通知其他实例刷新列表和最近使用', async () => {
  const writer = createManager()
  const reader = createManager()
  try {
    await reader.manager.initialize()
    const id = await writer.manager.saveTemplate({ name: '短线' })
    await vi.waitFor(() => expect(reader.manager.templates.peek().map(({ id }) => id)).toEqual([id]))

    await writer.manager.renameTemplate({ id, name: '波段' })
    await vi.waitFor(() => expect(reader.manager.templates.peek()[0]?.name).toBe('波段'))

    await writer.manager.applyTemplate({ id })
    await vi.waitFor(() => expect(reader.manager.recentTemplateIds.peek()).toEqual([id]))

    await writer.manager.deleteTemplate({ id })
    await vi.waitFor(() => {
      expect(reader.manager.templates.peek()).toEqual([])
      expect(reader.manager.recentTemplateIds.peek()).toEqual([])
    })
  } finally {
    await Promise.all([writer.manager.dispose(), reader.manager.dispose()])
    writer.kernel.dispose()
    reader.kernel.dispose()
  }
})

it('没有广播时，应用读取最新参数，列表重读能补上变更', async () => {
  vi.stubGlobal('BroadcastChannel', undefined)
  const writer = createManager()
  const reader = createManager()
  const indicatorId = registerTestIndicator('RSI')
  try {
    addSubIndicator(writer.kernel, indicatorId, { period: 14 })
    const id = await writer.manager.saveTemplate({ name: '短线' })
    await reader.manager.initialize()

    writer.kernel.indicator.actions.removeInstance(`instance-${indicatorId}`)
    addSubIndicator(writer.kernel, indicatorId, { period: 20 })
    expect(await writer.manager.saveTemplate({ name: '短线' })).toBe(id)
    await reader.manager.applyTemplate({ id })
    expect(reader.kernel.indicator.readonly.subPanes.peek()[0]?.params).toEqual({ period: 20 })

    await writer.manager.renameTemplate({ id, name: '波段' })
    expect(reader.manager.templates.peek()[0]?.name).toBe('短线')
    expect((await reader.manager.listTemplates())[0]?.name).toBe('波段')

    const applied = reader.appliedSnapshot()
    await writer.manager.deleteTemplate({ id })
    await expect(reader.manager.applyTemplate({ id })).rejects.toThrow('模板不存在')
    expect(reader.appliedSnapshot()).toBe(applied)
    expect(reader.manager.templates.peek()).toEqual([])
  } finally {
    vi.unstubAllGlobals()
    await Promise.all([writer.manager.dispose(), reader.manager.dispose()])
    writer.kernel.dispose()
    reader.kernel.dispose()
  }
})

it('升级旧库后保留模板参数、最近使用和无法识别的原始记录', async () => {
  const { kernel, manager, appliedSnapshot } = createManager()
  const indicatorId = 'RSI'
  registerPlotIndicatorFixture(definitions, {
    name: indicatorId,
    category: 'sub',
    defaultInputs: { period: 14 },
    compute: () => ({ plots: [], fills: [] }),
  })
  addSubIndicator(kernel, indicatorId, { period: 14 })
  const first = {
    version: 1,
    id: 'first',
    name: '旧模板一',
    workspaces: extractTemplate(kernel.snapshotViewWorkspaces()),
  }
  const second = { ...first, id: 'second', name: '旧模板二' }
  const future = { version: 99, id: 'future', name: '未来模板', payload: { original: [1, 2] } }
  const invalid = { ...first, id: 'invalid', name: '损坏模板', workspaces: {} }
  const legacyArchive = {
    documents: { first, second, future, invalid },
    recentIds: ['second', 'future', 'first'],
  }
  const storeName = INDICATOR_TEMPLATE_STORE.name
  const key = INDICATOR_TEMPLATE_ARCHIVE_KEY
  const legacy = createDatabaseDriver({
    ...indicatorTemplateDatabase,
    steps: indicatorTemplateDatabase.steps.filter((step) => step.version === 1),
  })
  const current = createDatabaseDriver(indicatorTemplateDatabase)

  try {
    await legacy.transaction([storeName], 'readwrite', (transaction) =>
      transaction.put(storeName, legacyArchive, key),
    )
    expect(await manager.listTemplates()).toEqual([
      { id: 'first', name: first.name, labels: [indicatorId], instanceCount: 1 },
      { id: 'second', name: second.name, labels: [indicatorId], instanceCount: 1 },
      {
        id: 'future',
        name: future.name,
        labels: [],
        instanceCount: 0,
        unavailableReason: '模板版本 99 不兼容',
      },
      {
        id: 'invalid',
        name: invalid.name,
        labels: [],
        instanceCount: 0,
        unavailableReason: '模板格式无法识别',
      },
    ])
    expect(manager.recentTemplateIds.peek()).toEqual(legacyArchive.recentIds)
    const readArchive = () =>
      current.transaction([storeName], 'readonly', (transaction) => transaction.get(storeName, key))
    expect(await readArchive()).toEqual({ ...legacyArchive, schemaVersion: 2 })
    await expect(
      legacy.transaction([storeName], 'readwrite', (transaction) =>
        transaction.put(storeName, {}, key),
      ),
    ).rejects.toThrow('存储版本高于当前页面')
    await expect(manager.applyTemplate({ id: future.id })).rejects.toThrow('模板版本 99 不兼容')
    await expect(manager.saveTemplate({ name: future.name })).rejects.toThrow('无法覆盖同名模板')
    const added = await manager.saveTemplate({ name: '新模板' })
    expect(await readArchive()).toEqual({
      ...legacyArchive,
      schemaVersion: 2,
      documents: { ...legacyArchive.documents, [added]: { ...first, id: added, name: '新模板' } },
    })
    await expect(manager.applyTemplate({ id: first.id })).resolves.toEqual({
      applied: 1,
      skipped: [],
    })
    expect(appliedSnapshot()).toEqual(first.workspaces)
    expect(kernel.indicator.readonly.subPanes.peek()[0]?.params).toEqual({ period: 14 })
  } finally {
    await Promise.all([manager.dispose(), legacy.dispose(), current.dispose()])
    kernel.dispose()
  }
})

it('归档版本无法识别时拒绝覆盖原始归档', async () => {
  const { kernel, manager } = createManager()
  const driver = createDatabaseDriver(indicatorTemplateDatabase)
  const storeName = INDICATOR_TEMPLATE_STORE.name
  const key = INDICATOR_TEMPLATE_ARCHIVE_KEY
  const archive = { schemaVersion: 99, documents: {}, recentIds: [], original: [1, 2] }
  try {
    await driver.transaction([storeName], 'readwrite', (transaction) =>
      transaction.put(storeName, archive, key),
    )
    await expect(manager.saveTemplate({ name: '新模板' })).rejects.toThrow('持久化记录格式无法识别')
    expect(
      await driver.transaction([storeName], 'readonly', (transaction) =>
        transaction.get(storeName, key),
      ),
    ).toEqual(archive)
  } finally {
    await Promise.all([manager.dispose(), driver.dispose()])
    kernel.dispose()
  }
})

it('保存后列表与归档一致，刷新仍可读回', async () => {
  const own = createManager()
  try {
    registerTestIndicator('MACD')
    addSubIndicator(own.kernel, 'MACD', { fast: 12 })
    await own.manager.initialize()

    const id = await own.manager.saveTemplate({ name: '短线' })
    expect(own.manager.templates.peek()).toEqual([
      { id, name: '短线', labels: ['MACD'], instanceCount: 1 },
    ])

    // 新实例模拟刷新：同一数据库读回同一份归档。
    const reopened = createManager()
    await reopened.manager.initialize()
    expect(reopened.manager.templates.peek().map(({ name }) => name)).toEqual(['短线'])
    await reopened.manager.dispose()
    reopened.kernel.dispose()
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('同名保存覆盖原模板，不新增副本', async () => {
  const own = createManager()
  try {
    registerTestIndicator('RSI')
    addSubIndicator(own.kernel, 'RSI')
    await own.manager.initialize()

    const first = await own.manager.saveTemplate({ name: '波段' })
    addSubIndicator(own.kernel, 'RSI-2')
    const second = await own.manager.saveTemplate({ name: '波段' })

    expect(second).toBe(first)
    expect(own.manager.templates.peek()).toHaveLength(1)
    expect(own.manager.templates.peek()[0]?.instanceCount).toBe(2)
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('应用模板只替换指标与副图，商品与周期保持不变', async () => {
  const own = createManager()
  try {
    registerTestIndicator('MACD')
    own.kernel.actions.setSymbols([
      makeSymbolSpec({ symbol: 'BTCUSDT', market: 'crypto', period: '240' }),
    ])
    addSubIndicator(own.kernel, 'MACD', { fast: 12, slow: 26 })
    await own.manager.initialize()
    const id = await own.manager.saveTemplate({ name: '加密' })

    // 换掉图上指标与品种，再应用模板：指标回来，品种不回来。
    own.kernel.indicator.actions.removeInstance('instance-MACD')
    own.kernel.actions.setSymbols([makeSymbolSpec({ symbol: 'AAPL', market: 'us', period: '1d' })])
    await own.manager.applyTemplate({ id })

    const spec = own.kernel.dataManager.readonly.currentSpec.peek()
    expect(spec?.instrument.symbol).toBe('AAPL')
    expect(spec?.period).toBe('1d')
    const subPanes = own.kernel.indicator.readonly.subPanes.peek()
    expect(subPanes.map(({ indicatorId }) => indicatorId)).toEqual(['MACD'])
    expect(subPanes[0]?.params).toEqual({ fast: 12, slow: 26 })
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('应用模板按最近使用顺序记录最近项，删除模板同时移出最近列表', async () => {
  const own = createManager()
  try {
    registerTestIndicator('KDJ')
    addSubIndicator(own.kernel, 'KDJ')
    await own.manager.initialize()
    const first = await own.manager.saveTemplate({ name: 'A' })
    const second = await own.manager.saveTemplate({ name: 'B' })

    await own.manager.applyTemplate({ id: first })
    await own.manager.applyTemplate({ id: second })
    expect(own.manager.recentTemplateIds.peek()).toEqual([second, first])

    await own.manager.deleteTemplate({ id: second })
    expect(own.manager.recentTemplateIds.peek()).toEqual([first])
    expect(own.manager.templates.peek().map(({ id }) => id)).toEqual([first])
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('名称为空白时拒绝保存，重名改名被拒绝', async () => {
  const own = createManager()
  try {
    registerTestIndicator('BOLL')
    await own.manager.initialize()
    await expect(own.manager.saveTemplate({ name: '   ' })).rejects.toThrow('模板名称不能为空')

    const first = await own.manager.saveTemplate({ name: 'X' })
    await own.manager.saveTemplate({ name: 'Y' })
    await expect(own.manager.renameTemplate({ id: first, name: 'Y' })).rejects.toThrow(
      '已存在同名模板',
    )
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('应用模板报告无法注册的指标，其余照常恢复', async () => {
  const own = createManager()
  try {
    addSubIndicator(own.kernel, 'script_removed')
    await own.manager.initialize()
    const id = await own.manager.saveTemplate({ name: '含失效脚本' })

    const result = await own.manager.applyTemplate({ id })
    expect(result.skipped).toEqual(['script_removed'])
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('模板只提取指标与窗格，不含图表设置、绘图与视口', async () => {
  const own = createManager()
  try {
    const extracted = extractTemplate(own.kernel.snapshotViewWorkspaces())
    expect(Object.keys(extracted)).toEqual([ChartWorkspaceId.KLine, ChartWorkspaceId.TimeShare])
    for (const workspace of Object.values(extracted)) {
      expect(Object.keys(workspace).sort()).toEqual(['instances', 'paneSpecs'])
    }
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('当前指标摘要与模板摘要共用汇总规则并随指标状态更新', async () => {
  const own = createManager()
  try {
    registerTestIndicator('MACD')
    await own.manager.initialize()
    own.kernel.indicator.actions.addInstance({
      instanceId: 'macd-1',
      indicatorId: 'MACD',
      paneId: 'pane-macd-1',
      params: {},
    })
    expect(own.manager.currentIndicators.peek()).toEqual([{ id: 'MACD', label: 'MACD', count: 1 }])

    own.kernel.indicator.actions.addInstance({
      instanceId: 'macd-2',
      indicatorId: 'MACD',
      paneId: 'pane-macd-2',
      params: {},
    })
    expect(own.manager.currentIndicators.peek()).toEqual([{ id: 'MACD', label: 'MACD', count: 2 }])

    const id = await own.manager.saveTemplate({ name: '汇总' })
    const summary = own.manager.templates.peek().find((template) => template.id === id)
    expect(summary?.labels).toEqual(['MACD x 2'])
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('摘要显示指标 name 元数据而不是 title', async () => {
  const own = createManager()
  try {
    registerTestIndicator('EXPMA', '指数移动平均')
    await own.manager.initialize()
    addSubIndicator(own.kernel, 'EXPMA')

    expect(own.manager.currentIndicators.peek()).toEqual([
      { id: 'EXPMA', label: 'EXPMA', count: 1 },
    ])
    const id = await own.manager.saveTemplate({ name: '名称' })
    const summary = own.manager.templates.peek().find((template) => template.id === id)
    expect(summary?.labels).toEqual(['EXPMA'])
  } finally {
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('按 indicatorIds 保存的模板重新打开后只恢复选中的指标', async () => {
  const own = createManager()
  const reopened = createManager()
  try {
    registerTestIndicator('MA')
    registerTestIndicator('MACD')
    await own.manager.initialize()
    addSubIndicator(own.kernel, 'MA')
    addSubIndicator(own.kernel, 'MACD')

    const id = await own.manager.saveTemplate({ name: '仅 MA', indicatorIds: ['MA'] })
    await reopened.manager.initialize()
    const summary = reopened.manager.templates.peek().find((template) => template.id === id)
    expect(summary?.labels).toEqual(['MA'])
    expect(summary?.instanceCount).toBe(1)

    const applied = await reopened.manager.applyTemplate({ id })
    expect(applied.applied).toBe(1)
    const kline = reopened.appliedSnapshot()?.[ChartWorkspaceId.KLine]
    expect(kline?.instances.map((instance) => instance.indicatorId)).toEqual(['MA'])
  } finally {
    await reopened.manager.dispose()
    reopened.kernel.dispose()
    await own.manager.dispose()
    own.kernel.dispose()
  }
})

it('按 indicatorIds 过滤模板实例并移除无引用副图', () => {
  const workspaces: TemplateWorkspaces = {
    [ChartWorkspaceId.KLine]: {
      instances: [
        {
          instanceId: 'ma-1',
          indicatorId: 'MA',
          paneId: 'main',
          ordinal: 0,
          params: {},
        },
        {
          instanceId: 'macd-1',
          indicatorId: 'MACD',
          paneId: 'pane-MACD',
          ordinal: 0,
          params: {},
        },
      ],
      paneSpecs: [
        { id: 'main', ratio: 1 },
        { id: 'pane-MACD', ratio: 1 },
      ],
    },
    [ChartWorkspaceId.TimeShare]: {
      instances: [],
      paneSpecs: [{ id: 'main', ratio: 1 }],
    },
  }

  const filtered = selectTemplateIndicators(workspaces, ['MA'])
  const kline = filtered[ChartWorkspaceId.KLine]
  expect(kline.instances.map((instance) => instance.indicatorId)).toEqual(['MA'])
  expect(kline.paneSpecs.map((spec) => spec.id)).toEqual(['main'])
})
