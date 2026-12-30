// 使用真实 Kernel 与 IndexedDB 替身验证布局归档、自动保存和列表顺序。
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { createTestDefinitions } from '@/engine/indicators/__tests__/helpers/definitionsTestKit.js'
import type { DefinitionRegistry } from '@/engine/indicators/registry/index.js'
import { createIndicatorCatalog } from '../../../controllers/indicatorCatalog/index.js'
import { PRICE_AXIS_RANGE_MODE } from '../../../foundation/config/priceAxisRangeMode.js'
import { createIndexedDbDocumentStore } from '../../../foundation/persistence/index.js'
import { ensureStore } from '../../../foundation/persistence/migration/impl/database.js'
import type { DatabaseDefinition } from '../../../foundation/persistence/migration/types.js'
import { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import { ScaleType } from '../../../foundation/types/scaleType.js'
import { makeSymbolSpec } from '../../data/__tests__/helpers/symbolSpecFixture.js'
import { drawingKindDefaultStyle } from '../../drawing/index.js'
import type { DrawingObject } from '../../drawing/types.js'
import { registerEmptyPlot } from '../../indicators/__tests__/helpers/plotIndicatorTestKit.js'
import { priceAxisId } from '../../pane/axisGroups.js'
import { MAIN_PANE_ID } from '../../pane/types.js'
import { createTestChartStateKernel } from '../../state/__tests__/helpers/createTestChartStateKernel.js'
import {
  chartDocumentDatabase,
  LEGACY_CHART_DOCUMENT_DATABASE_NAME,
  LEGACY_LAYOUT_DATABASE_NAME,
} from '../impl/layoutDatabase.js'
import { LayoutManager } from '../impl/layoutManager.js'
import {
  CHART_DOCUMENT_VERSION,
  type LayoutDocument,
  type LayoutSymbolSelection,
} from '../types.js'

/** 本用例独立的定义注册表。 */
let definitions: DefinitionRegistry

/** 每个用例使用独立数据库与注册表，避免归档与定义相互污染。 */
beforeEach(async () => {
  definitions = createTestDefinitions()
  for (const name of [
    chartDocumentDatabase.name,
    LEGACY_CHART_DOCUMENT_DATABASE_NAME,
    LEGACY_LAYOUT_DATABASE_NAME,
  ]) {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name)
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }
})

afterEach(() => vi.useRealTimers())

it('对比期间保存当前刻度，重载后退出恢复进入前的刻度和基准', async () => {
  const axisId = priceAxisId(MAIN_PANE_ID)
  const previousScale = { type: ScaleType.Percent, base: { mode: 'manual', value: 100 } } as const
  const autoPercent = { type: ScaleType.Percent, base: { mode: 'auto' } }
  const first = makeSymbolSpec({ symbol: 'CMP', market: 'CN', period: 'D' })
  const second = makeSymbolSpec({ symbol: 'OTHER', market: 'CN', period: 'D' })
  const source = createManager()
  try {
    await source.manager.initialize()
    source.kernel.axesState.actions.setScale(axisId, previousScale)
    source.kernel.actions.setComparisonSpecs([first])
    expect(source.manager.exportLayout().workspaces.kline.axes[axisId]?.scale).toEqual(autoPercent)

    source.kernel.axesState.actions.setScale(axisId, { type: ScaleType.Log })
    source.kernel.axesState.actions.setSide(axisId, 'left')
    source.kernel.actions.setComparisonSpecs([first, second])
    expect(source.manager.exportLayout().workspaces.kline.axes[axisId]?.scale.type).toBe(
      ScaleType.Log,
    )
    await source.manager.saveLayout({ name: '对比布局' })
  } finally {
    await source.manager.dispose()
    source.kernel.dispose()
  }

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.comparison.readonly.specs.peek()).toEqual([first, second])
    expect(restored.kernel.axesState.readonly.configs.peek()[axisId]).toMatchObject({
      scale: { type: ScaleType.Log },
      side: 'left',
    })

    restored.kernel.actions.setComparisonSpecs([])
    const document = restored.manager.exportLayout()
    expect(document.comparison).toBeUndefined()
    expect(document.workspaces.kline.axes[axisId]).toMatchObject({
      scale: previousScale,
      side: 'left',
    })
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

/** 以生产 Kernel 快照和恢复方法构造领域管理器。 */
function createManager(restore = true, storageId?: string) {
  const kernel = createTestChartStateKernel({ initialSettings: { theme: 'light' }, definitions })
  const manager = new LayoutManager(
    {
      exportLayout: () => kernel.exportLayout(),
      applyLayout: (document) => kernel.applyLayout(document),
      createLayout: () => kernel.createLayout(),
    },
    { restore, storageId },
  )
  return { kernel, manager }
}

/** 绕过当前文档编码，模拟浏览器里已有的旧记录。 */
function createRawLayoutStorage() {
  return createIndexedDbDocumentStore<unknown>({
    database: chartDocumentDatabase,
    storeName: 'layouts',
    key: 'documents',
    codec: { decode: (value) => value ?? null, encode: (value) => value },
  })
}

it('独立标签归档并发自动保存，重新挂载恢复各自指标、参数、窗格与活动布局', async () => {
  registerEmptyPlot(definitions, 'tab-layout-indicator')
  const first = createManager(true, 'tab-a')
  const second = createManager(true, 'tab-b')
  await Promise.all([first.manager.initialize(), second.manager.initialize()])
  const unsubscribe = [first, second].flatMap(({ kernel, manager }) => [
    kernel.indicator.readonly.workspaces.subscribe(() => manager.scheduleAutoSave()),
    kernel.pane.readonly.workspaces.subscribe(() => manager.scheduleAutoSave()),
  ])
  const firstId = first.kernel.paneManager.instances.add(
    'tab-layout-indicator',
    { period: 20 },
    'main',
  )!
  const secondId = second.kernel.paneManager.instances.add('tab-layout-indicator', { period: 14 })!
  const createdPaneId = first.kernel.paneManager.actions.addPane(MAIN_PANE_ID, 'below')!
  first.kernel.paneManager.instances.move(firstId, {
    kind: 'pane',
    paneId: createdPaneId,
  })
  const firstPane = first.kernel.indicator.readonly.instances.peek()[0]!.paneId
  const mergedId = first.kernel.paneManager.instances.add('tab-layout-indicator', { period: 50 })!
  first.kernel.paneManager.instances.move(mergedId, { kind: 'pane', paneId: firstPane })
  second.kernel.paneManager.instances.update(secondId, {
    hidden: true,
    params: { period: 7 },
  })
  const firstSnapshot = first.kernel.exportLayout().workspaces
  const secondSnapshot = second.kernel.exportLayout().workspaces
  expect(first.manager.layoutAutoSave.peek()).toBe(true)
  expect(second.manager.layoutAutoSave.peek()).toBe(true)
  expect(first.manager.layoutDirty.peek()).toBe(true)
  expect(second.manager.layoutDirty.peek()).toBe(true)
  const namedId = await first.manager.saveLayout({ name: '标签 A 布局' })
  for (const stop of unsubscribe) stop()
  await Promise.all([first.manager.dispose(), second.manager.dispose()])
  first.kernel.dispose()
  second.kernel.dispose()

  const restoredFirst = createManager(true, 'tab-a')
  const restoredSecond = createManager(true, 'tab-b')
  const defaultChart = createManager()
  try {
    await Promise.all([
      restoredFirst.manager.initialize(),
      restoredSecond.manager.initialize(),
      defaultChart.manager.initialize(),
    ])
    expect(restoredFirst.kernel.exportLayout().workspaces).toEqual(firstSnapshot)
    expect(restoredSecond.kernel.exportLayout().workspaces).toEqual(secondSnapshot)
    expect(restoredFirst.manager.activeLayoutId.peek()).toBe(namedId)
    expect(restoredSecond.manager.activeLayoutId.peek()).toBe('default')
    expect(restoredSecond.manager.layouts.peek().map((layout) => layout.name)).not.toContain(
      '标签 A 布局',
    )
    expect(defaultChart.kernel.indicator.readonly.instances.peek()).toEqual([])
  } finally {
    await Promise.all([
      restoredFirst.manager.dispose(),
      restoredSecond.manager.dispose(),
      defaultChart.manager.dispose(),
    ])
    restoredFirst.kernel.dispose()
    restoredSecond.kernel.dispose()
    defaultChart.kernel.dispose()
  }
})

it('布局保存一份高度，并支持未注册指标重载', async () => {
  const source = createManager()
  await source.manager.initialize()
  const document = source.kernel.createLayout()
  source.kernel.applyLayout({
    ...document,
    workspaces: {
      ...document.workspaces,
      kline: {
        instances: [
          {
            instanceId: 'pending-instance',
            indicatorId: 'pending-script',
            paneId: 'pending-pane',
            ordinal: 0,
            params: {},
          },
        ],
        paneSpecs: [
          { id: 'main', ratio: 0.83 },
          { id: 'pending-pane', ratio: 0.17 },
        ],
        axes: {},
      },
    },
  })
  const snapshot = source.kernel.exportLayout()
  expect(snapshot.version).toBe(CHART_DOCUMENT_VERSION)
  expect(snapshot.workspaces.kline).not.toHaveProperty('paneRatios')
  source.manager.scheduleAutoSave()
  await source.manager.dispose()
  source.kernel.dispose()

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.exportLayout().workspaces).toEqual(snapshot.workspaces)
    expect(restored.kernel.indicator.readonly.subPanes.peek()).toHaveLength(1)
    expect(restored.kernel.pane.readonly.paneRatios.peek()).toEqual({
      main: 0.83,
      'pending-pane': 0.17,
    })
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it('leaves unknown drawing kinds untouched instead of failing the layout load', async () => {
  const { manager, kernel } = createManager()
  const storage = createRawLayoutStorage()
  const labels = { line: { 1: { text: 'Legacy', position: 'start' } } }
  try {
    await storage.write({
      activeId: 'default',
      autoSave: false,
      documents: {
        default: {
          ...kernel.createLayout(),
          id: 'default',
          name: 'Corrupt chart',
          drawings: [
            {
              id: 'junk',
              kind: 'not-a-drawing',
              paneId: MAIN_PANE_ID,
              visible: true,
              style: { stroke: '#486cff' },
              params: {},
              anchors: [],
              labels,
            },
          ],
        },
      },
    })
    await manager.initialize()
    expect(kernel.exportLayout().drawings?.[0]?.labels).toEqual(labels)
  } finally {
    await manager.dispose()
    await storage.dispose()
    kernel.dispose()
  }
})

/** 按生产订阅方式把图元变更交给布局自动保存，返回释放订阅的方法。 */
function subscribeDrawingAutoSave({ kernel, manager }: ReturnType<typeof createManager>) {
  return kernel.drawing.readonly.drawings.subscribe(() => manager.scheduleAutoSave())
}

it('收藏独立于开启状态，随布局保存、复制和恢复，旧布局清空收藏', async () => {
  definitions.register([
    {
      kind: 'descriptor',
      candidate: { key: 'layout-test', origin: 'third-party', identity: 'native' },
      descriptor: {
        kind: 'indicator',
        name: 'layout-test',
        displayName: 'Layout test',
        category: 'main',
        defaultPaneId: 'main',
      },
    },
  ])
  const definition = createIndicatorCatalog(definitions)()[0]
  if (!definition) throw new Error('测试指标未注册')
  const first = createManager()
  await first.manager.initialize()
  const unsubscribe = first.kernel.indicator.readonly.favoriteIndicatorIds.subscribe(() =>
    first.manager.scheduleAutoSave(),
  )
  try {
    const revision = first.kernel.indicator.readonly.configRevision.peek()
    const instances = first.kernel.indicator.readonly.instances.peek()
    first.kernel.indicator.actions.setFavorite(definition.id, true)
    first.kernel.indicator.actions.setFavorite(definition.id, true)
    expect(first.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([definition.id])
    expect(first.kernel.indicator.readonly.instances.peek()).toBe(instances)
    expect(first.kernel.indicator.readonly.configRevision.peek()).toBe(revision)
    expect(first.manager.layoutDirty.peek()).toBe(true)
    const exported = first.manager.exportLayout()
    expect(exported.favoriteIndicatorIds).not.toBe(
      first.kernel.indicator.readonly.favoriteIndicatorIds.peek(),
    )
    const id = await first.manager.saveLayout({ name: '收藏布局' })
    const copy = await first.manager.duplicateLayout({ id, name: '收藏副本' })
    await first.manager.createLayout({ name: '空收藏布局' })
    expect(first.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([])
    await first.manager.switchLayout({ id: copy })
    expect(first.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([definition.id])
    const { favoriteIndicatorIds: _favorites, ...legacy } = exported
    await first.manager.applyLayout(legacy)
    expect(first.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([])
    await first.manager.switchLayout({ id })
  } finally {
    unsubscribe()
    await first.manager.dispose()
    first.kernel.dispose()
  }
  const restored = createManager()
  await restored.manager.initialize()
  const unsubscribeRestored = restored.kernel.indicator.readonly.favoriteIndicatorIds.subscribe(
    () => restored.manager.scheduleAutoSave(),
  )
  try {
    expect(restored.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([definition.id])
    restored.kernel.indicator.actions.setFavorite(definition.id, false)
    expect(restored.manager.layoutDirty.peek()).toBe(true)
  } finally {
    unsubscribeRestored()
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
  const final = createManager()
  try {
    await final.manager.initialize()
    expect(final.kernel.indicator.readonly.favoriteIndicatorIds.peek()).toEqual([])
  } finally {
    await final.manager.dispose()
    final.kernel.dispose()
  }
})

/** 构造带时间锚点与工作区身份的真实绘图文档，供存储往返用例复用。 */
function createDrawing(): DrawingObject {
  return {
    id: 'layout-trend-line',
    kind: 'trend-line',
    paneId: MAIN_PANE_ID,
    workspaceId: 'kline',
    visible: true,
    anchors: [
      { id: 'start', type: 'point', time: 1_700_000_000_000, price: 10 },
      { id: 'end', type: 'point', time: 1_700_086_400_000, price: 12 },
    ],
    params: {},
    style: { ...drawingKindDefaultStyle('trend-line'), stroke: '#2962ff' },
  }
}

it('绘图随布局落盘，复制保留图元，新建与缺少绘图的文档清空图元和选择', async () => {
  const { kernel, manager } = createManager()
  try {
    await manager.initialize()
    const drawing = createDrawing()
    kernel.drawing.actions.commitDocument([drawing], [drawing.id])
    const exported = manager.exportLayout()
    expect(exported.drawings).toEqual([drawing])
    expect(exported.drawings).not.toBe(kernel.drawing.readonly.drawings.peek())
    const id = await manager.saveLayout({ name: '带绘图' })
    const copy = await manager.duplicateLayout({ id, name: '绘图副本' })
    await manager.createLayout({ name: '空布局' })
    expect(kernel.drawing.readonly.drawings.peek()).toEqual([])
    expect(kernel.drawing.readonly.selectedDrawingIds.peek()).toEqual([])
    await manager.switchLayout({ id: copy })
    expect(kernel.drawing.readonly.drawings.peek()).toEqual([drawing])
    kernel.drawing.actions.setSelectedDrawingIds([drawing.id])
    const { drawings: _drawings, ...withoutDrawings } = exported
    await manager.applyLayout(withoutDrawings)
    expect(kernel.drawing.readonly.drawings.peek()).toEqual([])
    expect(kernel.drawing.readonly.selectedDrawingIds.peek()).toEqual([])
    await manager.switchLayout({ id })
  } finally {
    await manager.dispose()
    kernel.dispose()
  }
  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.drawing.readonly.drawings.peek()).toEqual([createDrawing()])
    expect(restored.kernel.drawing.readonly.selectedDrawingIds.peek()).toEqual([])
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it('绘图修改和删除通过自动保存落盘，重新打开不复活已删除的图元', async () => {
  const first = createManager()
  await first.manager.initialize()
  // 复用生产中的信号订阅，验证绘图变化会标记文档，而选择变化不会进入快照。
  const unsubscribe = subscribeDrawingAutoSave(first)
  try {
    const drawing = createDrawing()
    first.kernel.drawing.actions.commitDocument([drawing], [drawing.id])
    expect(first.manager.layoutDirty.peek()).toBe(true)
    await first.manager.saveLayout({ name: '绘图自动保存' })
    first.kernel.drawing.actions.setSelectedDrawingIds([])
    expect(first.manager.layoutDirty.peek()).toBe(false)
    first.kernel.drawing.actions.setDrawings([{ ...drawing, visible: false }])
    expect(first.manager.layoutDirty.peek()).toBe(true)
  } finally {
    unsubscribe()
    await first.manager.dispose()
    first.kernel.dispose()
  }
  const second = createManager()
  await second.manager.initialize()
  const unsubscribeSecond = subscribeDrawingAutoSave(second)
  try {
    expect(second.kernel.drawing.readonly.drawings.peek()).toEqual([
      { ...createDrawing(), visible: false },
    ])
    second.kernel.drawing.actions.clearDrawings()
    expect(second.manager.layoutDirty.peek()).toBe(true)
  } finally {
    unsubscribeSecond()
    await second.manager.dispose()
    second.kernel.dispose()
  }
  const final = createManager()
  try {
    await final.manager.initialize()
    expect(final.kernel.drawing.readonly.drawings.peek()).toEqual([])
  } finally {
    await final.manager.dispose()
    final.kernel.dispose()
  }
})

it('全部设置随布局保存和切换，复制与重命名不改变当前图表', async () => {
  const { kernel, manager } = createManager()
  try {
    await manager.initialize()
    kernel.settings.actions.patch({
      theme: 'dark',
      rendererBackend: 'canvas',
      marketDataCacheMaxMiB: 200,
      enableCanvasProfiler: true,
    })
    const dark = await manager.saveLayout({ name: '深色' })
    const copy = await manager.duplicateLayout({ id: dark, name: '副本' })
    await manager.renameLayout({ id: copy, name: '工作布局' })
    expect(manager.activeLayoutId.peek()).toBe(dark)
    const created = await manager.createLayout({ name: '新布局' })
    expect(kernel.settings.readonly.settings.peek().marketDataCacheMaxMiB).toBe(50)
    expect(kernel.settings.readonly.settings.peek().enableCanvasProfiler).toBe(false)
    await manager.switchLayout({ id: copy })
    expect(kernel.settings.readonly.settings.peek().theme).toBe('dark')
    // 切换活动文档不改变列表顺序，选中项停留在原位置。
    expect(manager.layouts.peek().map((layout) => layout.id)).toEqual([
      'default',
      dark,
      copy,
      created,
    ])
    expect(manager.activeLayoutId.peek()).toBe(copy)
    expect(kernel.exportLayout().settings).toMatchObject({
      rendererBackend: 'canvas',
      marketDataCacheMaxMiB: 200,
      enableCanvasProfiler: true,
    })
    await expect(manager.deleteLayout({ id: 'default' })).rejects.toThrow()
    await expect(manager.deleteLayout({ id: copy })).rejects.toThrow()
    await manager.deleteLayout({ id: dark })
  } finally {
    await manager.dispose()
    kernel.dispose()
  }
  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.settings.readonly.settings.peek()).toMatchObject({
      theme: 'dark',
      rendererBackend: 'canvas',
      marketDataCacheMaxMiB: 200,
      enableCanvasProfiler: true,
    })
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it('自动保存补写最后一次变更，重新打开恢复活动布局和列表顺序', async () => {
  const { kernel, manager } = createManager()
  await manager.initialize()
  const id = await manager.saveLayout({ name: '常用布局' })
  kernel.settings.actions.patch({ theme: 'dark' })
  manager.scheduleAutoSave()
  expect(manager.layoutDirty.peek()).toBe(true)
  await manager.dispose()
  kernel.dispose()

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.manager.activeLayoutId.peek()).toBe(id)
    expect(restored.manager.layouts.peek().map((layout) => layout.id)).toEqual(['default', id])
    expect(restored.kernel.settings.readonly.settings.peek().theme).toBe('dark')
    await restored.manager.setLayoutAutoSave({ enabled: false })
    restored.kernel.settings.actions.patch({ theme: 'light' })
    restored.manager.scheduleAutoSave()
    await restored.manager.dispose()
  } finally {
    restored.kernel.dispose()
  }

  const final = createManager()
  try {
    await final.manager.initialize()
    expect(final.manager.layoutAutoSave.peek()).toBe(false)
    expect(final.kernel.settings.readonly.settings.peek().theme).toBe('dark')
  } finally {
    await final.manager.dispose()
    final.kernel.dispose()
  }
})

it('布局只持久化稳定品种身份和序列选择，重新打开交给恢复入口', async () => {
  const symbol: SymbolSpec = {
    period: 'D',
    adjust: 'splits',
    instrument: {
      id: 'NASDAQ:AAPL',
      source: 'fixture',
      symbol: 'AAPL',
      name: 'Apple',
      instrumentType: 'stock',
      exchange: 'NASDAQ',
      marketModelId: 'US',
      providerRef: { exchange: 'NASDAQ' },
      capabilities: { bars: { periods: ['D'], adjustments: ['splits'] } },
    },
  }
  const first = createManager()
  await first.manager.initialize()
  first.kernel.actions.setSymbols([symbol])
  const snapshot = first.kernel.exportLayout()
  const selection = {
    source: 'fixture',
    instrumentId: 'NASDAQ:AAPL',
    symbol: 'AAPL',
    period: 'D',
    adjust: 'splits',
  }
  expect(snapshot.currentSymbol).toEqual(selection)
  const id = await first.manager.saveLayout({ name: 'Apple 日线' })
  // 品种切换也会触发自动保存；这里直接调用调度入口以隔离行情网络请求。
  first.kernel.actions.setSymbols([{ ...symbol, period: '60', adjust: 'none' }])
  first.manager.scheduleAutoSave()
  expect(first.manager.layoutDirty.peek()).toBe(true)
  await first.manager.dispose()
  first.kernel.dispose()

  const restoredKernel = createTestChartStateKernel()
  let restoredSymbol: LayoutSymbolSelection | null | undefined
  const restored = new LayoutManager({
    exportLayout: () => restoredKernel.exportLayout(),
    createLayout: () => restoredKernel.createLayout(),
    applyLayout: (document) => {
      restoredSymbol = document.currentSymbol
      restoredKernel.applyLayout(document)
    },
  })
  try {
    await restored.initialize()
    expect(restored.activeLayoutId.peek()).toBe(id)
    expect(restoredSymbol).toEqual({ ...selection, period: '60', adjust: 'none' })
  } finally {
    await restored.dispose()
    restoredKernel.dispose()
  }
})

it('视口快照随布局文档归档', async () => {
  const { kernel, manager } = createManager()
  const storage = createRawLayoutStorage()
  try {
    await manager.initialize()
    const key = 'US:AAPL:D:none:Kline'
    const snapshot = { fromTime: 1_700_000_000_000, toTime: 1_700_086_400_000 }
    kernel.viewMemory.importMap({ [key]: snapshot })
    const id = await manager.saveLayout({ name: '带视口' })
    expect(manager.exportLayout().viewport).toEqual({ [key]: snapshot })

    // 归档里保存的是同一份视图；应用到图表由 Chart.applyLayout 负责。
    const archive = (await storage.read()) as {
      documents: Record<string, { viewport?: Record<string, unknown> }>
    }
    expect(archive.documents[id]?.viewport).toEqual({ [key]: snapshot })
  } finally {
    await manager.dispose()
    await storage.dispose()
    kernel.dispose()
  }
})

it('手动范围随布局归档往返，自动口径的范围值不落盘', async () => {
  const { kernel, manager } = createManager()
  const axisId = priceAxisId(MAIN_PANE_ID)
  try {
    await manager.initialize()
    // 自动口径不保存范围：轴范围由每帧重新拟合。
    kernel.axesState.actions.setRange(axisId, { mode: PRICE_AXIS_RANGE_MODE.Ratio })
    expect(manager.exportLayout().workspaces.kline.axes[axisId]?.range).toEqual({
      mode: PRICE_AXIS_RANGE_MODE.Ratio,
    })

    const manualRange = { minPrice: 1, maxPrice: 2 }
    kernel.axesState.actions.setRange(axisId, {
      mode: PRICE_AXIS_RANGE_MODE.Manual,
      range: manualRange,
    })
    await manager.saveLayout({ name: '手动范围' })
    expect(manager.exportLayout().workspaces.kline.axes[axisId]?.range).toEqual({
      mode: PRICE_AXIS_RANGE_MODE.Manual,
      range: manualRange,
    })
  } finally {
    await manager.dispose()
    kernel.dispose()
  }

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.axesState.readonly.workspaces.peek().kline[axisId]).toMatchObject({
      range: { mode: PRICE_AXIS_RANGE_MODE.Manual, range: { minPrice: 1, maxPrice: 2 } },
    })
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it('高频视口变化合并为静止后的一次比较，销毁前补齐待检查的变更', async () => {
  const kernel = createTestChartStateKernel({ initialSettings: { theme: 'light' } })
  let exports = 0
  const manager = new LayoutManager({
    exportLayout: () => {
      exports++
      return kernel.exportLayout()
    },
    applyLayout: (document) => kernel.applyLayout(document),
    createLayout: () => kernel.createLayout(),
  })
  await manager.initialize()
  const id = await manager.saveLayout({ name: '视口' })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  exports = 0
  kernel.settings.actions.patch({ theme: 'dark' })
  for (let frame = 0; frame < 60; frame++) manager.scheduleCoalescedAutoSave()
  // 逐帧通知不导出布局，静止后只比较一次。
  expect(exports).toBe(0)
  expect(manager.layoutDirty.peek()).toBe(false)
  await vi.advanceTimersByTimeAsync(300)
  expect(exports).toBe(1)
  expect(manager.layoutDirty.peek()).toBe(true)
  await manager.saveLayout({ id, name: '视口' })

  // 静止计时未到即销毁：待检查的变更仍要落盘。
  kernel.settings.actions.patch({ theme: 'light' })
  manager.scheduleCoalescedAutoSave()
  await manager.dispose()
  kernel.dispose()

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.manager.activeLayoutId.peek()).toBe(id)
    expect(restored.kernel.settings.readonly.settings.peek().theme).toBe('light')
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it.each([true, false])('restore: %s 控制启动恢复，手动切换始终生效', async (restore) => {
  const source = createManager()
  source.kernel.settings.actions.patch({ theme: 'dark' })
  const savedId = await source.manager.saveLayout({ name: 'saved' })
  await source.manager.dispose()
  source.kernel.dispose()

  const target = createManager(restore)
  try {
    await target.manager.initialize()
    expect(target.kernel.settings.readonly.settings.peek().theme).toBe(restore ? 'dark' : 'light')
    expect(target.manager.activeLayoutId.peek()).toBe(savedId)

    target.kernel.settings.actions.patch({ theme: 'light' })
    await target.manager.switchLayout({ id: savedId })
    expect(target.kernel.settings.readonly.settings.peek().theme).toBe('dark')
  } finally {
    await target.manager.dispose()
    target.kernel.dispose()
  }
})

it('活动布局回填失败时仍发布布局列表并显示错误', async () => {
  const source = createManager()
  const savedId = await source.manager.saveLayout({ name: '已存布局' })
  await source.manager.dispose()
  source.kernel.dispose()

  const kernel = createTestChartStateKernel({ initialSettings: { theme: 'light' }, definitions })
  const manager = new LayoutManager({
    exportLayout: () => kernel.exportLayout(),
    applyLayout: () => {
      throw new Error('布局文档无效')
    },
    createLayout: () => kernel.createLayout(),
  })
  try {
    await expect(manager.initialize()).resolves.toBeUndefined()
    expect(manager.layoutSaveError.peek()).toBe('布局文档无效')
    expect(manager.layouts.peek().map((layout) => layout.name)).toEqual(['默认布局', '已存布局'])
    await expect(manager.listLayouts()).resolves.toHaveLength(2)
    expect(manager.activeLayoutId.peek()).toBe(savedId)
  } finally {
    await manager.dispose()
    kernel.dispose()
  }
})

it('活动布局回填失败后自动保存保持关闭，不覆盖已存布局', async () => {
  const source = createManager()
  source.kernel.settings.actions.patch({ theme: 'dark' })
  await source.manager.saveLayout({ name: '暗色布局' })
  await source.manager.dispose()
  source.kernel.dispose()

  const failingKernel = createTestChartStateKernel({
    initialSettings: { theme: 'light' },
    definitions,
  })
  const failingManager = new LayoutManager({
    exportLayout: () => failingKernel.exportLayout(),
    applyLayout: () => {
      throw new Error('布局文档无效')
    },
    createLayout: () => failingKernel.createLayout(),
  })
  try {
    await failingManager.initialize()
    failingKernel.settings.actions.patch({ theme: 'light' })
    failingManager.scheduleAutoSave()
  } finally {
    await failingManager.dispose()
    failingKernel.dispose()
  }

  const restored = createManager()
  try {
    await restored.manager.initialize()
    expect(restored.kernel.settings.readonly.settings.peek().theme).toBe('dark')
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

it('归档无法恢复时保留原始记录，不创建默认布局', async () => {
  const { manager } = createManager()
  const storage = createRawLayoutStorage()
  const record = {
    activeId: 'legacy',
    autoSave: true,
    documents: { legacy: { version: 0, id: 'legacy', name: 'Old chart' } },
  }
  try {
    await storage.write(record)
    await manager.initialize()
    expect(manager.layoutSaveError.peek()).toBeTruthy()
    expect(await storage.read()).toEqual(record)
  } finally {
    await manager.dispose()
    await storage.dispose()
  }
})

it('轴配置按工作区独立往返，工具栏快照随布局恢复', async () => {
  const { kernel, manager } = createManager()
  const axisId = priceAxisId(MAIN_PANE_ID)
  try {
    await manager.initialize()
    kernel.axesState.actions.setScale(axisId, { type: ScaleType.Log })
    kernel.axesState.actions.setSide(axisId, 'left')
    kernel.axesState.actions.setRange(axisId, {
      mode: PRICE_AXIS_RANGE_MODE.Manual,
      range: { minPrice: 1, maxPrice: 2 },
    })
    kernel.pane.actions.setActiveWorkspace(ChartWorkspaceId.TimeShare)
    kernel.axesState.actions.setScale(axisId, {
      type: ScaleType.Percent,
      base: { mode: 'manual', value: 100 },
    })

    kernel.drawing.actions.setDrawingTool('trend-line')
    kernel.drawing.actions.setMagnetMode('weak')
    kernel.drawing.actions.setContinuousDrawing(true)
    kernel.drawing.actions.setGlobalDrawingLock(true)
    await manager.saveLayout({ name: '轴与工具栏' })
  } finally {
    await manager.dispose()
    kernel.dispose()
  }

  const restored = createManager()
  try {
    await restored.manager.initialize()
    const workspaces = restored.kernel.axesState.readonly.workspaces.peek()
    expect(workspaces.kline[axisId]).toMatchObject({
      side: 'left',
      scale: { type: ScaleType.Log },
      range: { mode: PRICE_AXIS_RANGE_MODE.Manual, range: { minPrice: 1, maxPrice: 2 } },
    })
    expect(workspaces.timeshare[axisId]).toMatchObject({
      scale: { type: ScaleType.Percent, base: { mode: 'manual', value: 100 } },
    })
    const toolbar = restored.kernel.drawing.readonly.toolbar.peek()
    expect(toolbar).toMatchObject({
      tool: 'trend-line',
      magnetMode: 'weak',
      continuousDrawing: true,
      globalDrawingLock: true,
    })
  } finally {
    await restored.manager.dispose()
    restored.kernel.dispose()
  }
})

/** 旧库结构：只建 layouts store，版本与历史库一致。 */
function legacyDatabase(name: string, version: number): DatabaseDefinition {
  return {
    name,
    stores: [{ name: 'layouts' }],
    steps: [{ version, execute: (database) => ensureStore(database, { name: 'layouts' }) }],
  }
}

async function writeLegacyArchive(name: string, version: number, archive: unknown): Promise<void> {
  const store = createIndexedDbDocumentStore<unknown>({
    database: legacyDatabase(name, version),
    storeName: 'layouts',
    key: 'documents',
    codec: { decode: (value) => value ?? null, encode: (value) => value },
  })
  try {
    await store.write(archive)
  } finally {
    await store.dispose()
  }
}

async function readLegacyArchive(name: string, version: number): Promise<unknown> {
  const store = createIndexedDbDocumentStore<unknown>({
    database: legacyDatabase(name, version),
    storeName: 'layouts',
    key: 'documents',
    codec: { decode: (value) => value ?? null, encode: (value) => value },
  })
  try {
    return await store.read()
  } finally {
    await store.dispose()
  }
}

/** 构造最小 v6 旧布局文档；只声明用例关心的差异字段。 */
function v6Document(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 6,
    id: 'default',
    name: '默认布局',
    workspaces: {
      kline: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: {},
      },
      timeshare: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: {},
      },
    },
    panePriceAxisModes: {},
    panePriceAxisRanges: {},
    axisBaseValues: {},
    settings: {},
    drawings: [],
    systemObjects: { hidden: [], z: {}, paneId: {} },
    favoriteIndicatorIds: [],
    viewport: {},
    ...overrides,
  }
}

it('把旧 v8 与 v1 布局一次性翻译成 v2，旧记录保留', async () => {
  const axisId = priceAxisId(MAIN_PANE_ID)
  const v1Document = {
    version: 1,
    id: 'default',
    name: 'v1 默认',
    workspaces: {
      kline: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        axes: {
          [axisId]: {
            side: 'left',
            rangeMode: PRICE_AXIS_RANGE_MODE.Manual,
            range: { minPrice: 1, maxPrice: 2 },
          },
        },
      },
      timeshare: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        axes: {},
      },
    },
    settings: { theme: 'dark' },
    drawings: [],
    favoriteIndicatorIds: [],
    interaction: {
      tool: 'cursor',
      groupMemory: {},
      magnetMode: 'off',
      continuousDrawing: false,
      globalDrawingLock: false,
    },
  }
  const v8Document = {
    version: 8,
    id: 'v8-only',
    name: 'v8 独有',
    workspaces: {
      kline: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: { 'object:plugin:candle': 'log' },
      },
      timeshare: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: {},
      },
    },
    panePriceAxisModes: { 'object:plugin:candle': 'manual' },
    panePriceAxisRanges: { 'object:plugin:candle': { minPrice: 5, maxPrice: 6 } },
    axisBaseValues: {},
    settings: { theme: 'light', priceAxisPosition: 'left', mainRightAxisTypeSetting: 'log' },
    drawings: [],
    systemObjects: { hidden: [], z: {}, paneId: {} },
    viewport: {},
  }
  await writeLegacyArchive(LEGACY_CHART_DOCUMENT_DATABASE_NAME, 1, {
    documents: {
      default: v1Document,
      'v1-only': { ...v1Document, id: 'v1-only', name: 'v1 独有' },
    },
    activeId: 'default',
    autoSave: false,
  })
  await writeLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6, {
    documents: {
      default: { ...v8Document, id: 'default', name: 'v8 默认' },
      'v8-only': v8Document,
    },
    activeId: 'v8-only',
    autoSave: true,
  })

  const { kernel, manager } = createManager()
  try {
    await manager.initialize()
    expect(manager.layoutSaveError.peek()).toBeNull()
    expect(manager.layoutAutoSave.peek()).toBe(false)
    expect(manager.activeLayoutId.peek()).toBe('default')
    expect((await manager.listLayouts()).map((layout) => layout.id)).toEqual([
      'default',
      'v1-only',
      'legacy-default',
      'v8-only',
    ])
    const active = kernel.exportLayout()
    expect(active.version).toBe(CHART_DOCUMENT_VERSION)
    expect(active.settings?.theme).toBe('dark')
    expect(active.workspaces.kline.axes[axisId]).toMatchObject({
      side: 'left',
      range: { mode: PRICE_AXIS_RANGE_MODE.Manual, range: { minPrice: 1, maxPrice: 2 } },
    })

    await manager.switchLayout({ id: 'legacy-default' })
    const migrated = kernel.exportLayout()
    expect(migrated.workspaces.kline.axes[axisId]).toMatchObject({
      side: 'left',
      scale: { type: ScaleType.Log },
      range: { mode: PRICE_AXIS_RANGE_MODE.Manual, range: { minPrice: 5, maxPrice: 6 } },
    })
    expect(migrated.settings?.theme).toBe('light')

    expect(await readLegacyArchive(LEGACY_CHART_DOCUMENT_DATABASE_NAME, 1)).not.toBeNull()
    expect(await readLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6)).not.toBeNull()
  } finally {
    await manager.dispose()
    kernel.dispose()
  }
})

it('把 v6 布局连同旧图元迁移到 v2，旧记录保留', async () => {
  const axisId = priceAxisId(MAIN_PANE_ID)
  const v6 = v6Document({
    id: 'v6-default',
    name: 'v6 默认',
    currentSymbol: {
      source: 'gotdx',
      instrumentId: '1',
      symbol: '600000',
      period: 'D',
      adjust: 'none',
    },
    workspaces: {
      kline: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: { 'object:plugin:candle': 'log' },
      },
      timeshare: {
        instances: [],
        paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
        paneScaleTypes: {},
      },
    },
    panePriceAxisModes: { 'object:plugin:candle': 'manual' },
    panePriceAxisRanges: { 'object:plugin:candle': { minPrice: 5, maxPrice: 6 } },
    settings: {
      theme: 'dark',
      priceAxisPosition: 'left',
      mainRightAxisTypeSetting: 'log',
    },
    drawings: [
      {
        id: 'legacy-rect',
        kind: 'rectangle',
        paneId: MAIN_PANE_ID,
        visible: true,
        anchors: [
          { id: 'a', type: 'point', time: 1_000, price: 100 },
          { id: 'b', type: 'point', time: 2_000, price: 200 },
        ],
        params: {},
        style: {
          stroke: '#ff0000',
          fill: '#2962ff',
          fillOpacity: 0.1,
          strokeStyle: 'arrow_both',
        },
      },
    ],
  })
  await writeLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6, {
    documents: { 'v6-default': v6 },
    activeId: 'v6-default',
    autoSave: true,
  })

  const { kernel, manager } = createManager()
  try {
    await manager.initialize()
    expect(manager.layoutSaveError.peek()).toBeNull()
    expect(manager.layouts.peek().map((layout) => layout.id)).toEqual(['v6-default', 'default'])
    expect(manager.activeLayoutId.peek()).toBe('v6-default')
    const active = kernel.exportLayout()
    expect(active.settings?.theme).toBe('dark')
    expect(active.workspaces.kline.axes[axisId]).toMatchObject({
      side: 'left',
      scale: { type: ScaleType.Log },
      range: {
        mode: PRICE_AXIS_RANGE_MODE.Manual,
        range: { minPrice: 5, maxPrice: 6 },
      },
    })
    const drawing = active.drawings?.[0]
    expect(drawing).toBeDefined()
    expect(drawing?.style.fill).toMatch(/^#2962ff[0-9a-f]{2}$/)
    expect(drawing?.style).not.toHaveProperty('fillOpacity')
    expect(drawing?.style.strokeStyle).toBe('solid')
    expect(drawing?.style.arrow).toBe('both')
  } finally {
    await manager.dispose()
    kernel.dispose()
  }
  expect(await readLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6)).not.toBeNull()
})

it('旧布局迁移失败时不写默认 v2 归档，修复旧记录后可重试', async () => {
  await writeLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6, {
    documents: { default: v6Document({ version: 5 }) },
    activeId: 'default',
    autoSave: true,
  })
  const storage = createRawLayoutStorage()
  const first = createManager()
  try {
    await first.manager.initialize()
    expect(first.manager.layoutSaveError.peek()).toBe(
      `旧布局无法迁移：${LEGACY_LAYOUT_DATABASE_NAME}`,
    )
    expect(await storage.read()).toBeNull()
  } finally {
    await first.manager.dispose()
    first.kernel.dispose()
  }

  await writeLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6, {
    documents: { default: v6Document({ name: '修复后的布局' }) },
    activeId: 'default',
    autoSave: true,
  })
  const second = createManager()
  try {
    await second.manager.initialize()
    expect(second.manager.layoutSaveError.peek()).toBeNull()
    expect(second.manager.layouts.peek().map((layout) => layout.name)).toContain('修复后的布局')
  } finally {
    await second.manager.dispose()
    second.kernel.dispose()
    await storage.dispose()
  }
})

it('已有 v2 归档与旧布局无损合并，迁移标记阻止重复追加', async () => {
  const placeholderKernel = createTestChartStateKernel({
    initialSettings: { theme: 'light' },
    definitions,
  })
  const placeholder = {
    ...placeholderKernel.createLayout(),
    id: 'default',
    name: '默认布局',
  }
  placeholderKernel.dispose()
  const storage = createRawLayoutStorage()
  await storage.write({
    documents: { default: placeholder },
    activeId: 'default',
    autoSave: true,
  })
  await storage.dispose()
  await writeLegacyArchive(LEGACY_LAYOUT_DATABASE_NAME, 6, {
    documents: {
      default: v6Document({ name: '旧默认' }),
      old: v6Document({ id: 'old', name: '旧布局' }),
    },
    activeId: 'default',
    autoSave: true,
  })

  for (let run = 0; run < 2; run += 1) {
    const { kernel, manager } = createManager()
    try {
      await manager.initialize()
      expect(manager.layoutSaveError.peek()).toBeNull()
      expect(manager.layouts.peek().map((layout) => layout.id)).toEqual([
        'default',
        'legacy-default',
        'old',
      ])
    } finally {
      await manager.dispose()
      kernel.dispose()
    }
  }
})
