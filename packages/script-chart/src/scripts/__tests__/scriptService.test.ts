/** 完整脚本生命周期：提交快照、版本冲突、失败隔离及删除。 */
import 'fake-indexeddb/auto'
import type { IndicatorMarketContext, LogEvent } from '@363045841yyt/klinechart-plot-contracts'
import { createDefinitionRegistry, type DefinitionRegistry } from '@363045841yyt/klinechart-core'
import { builtinScriptSources, type QuickJSLibrary } from '@363045841yyt/klinechart-script'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createScriptService as createService } from '../impl/createScriptService.js'
import { createIndexedDbScriptPersistence } from '../impl/scriptPersistence.js'
import type {
  ScriptPersistence,
  ScriptService,
  ScriptServiceOptions,
  ScriptWorkspace,
} from '../types.js'
import { testScriptPool } from './helpers/scriptTestPool.js'

/** 用例只声明差异：线程与内置源码由替身补齐。 */
function createScriptService(
  libraries: readonly QuickJSLibrary[],
  options: Omit<
    ScriptServiceOptions,
    'builtinSources' | 'createWorkerPool' | 'persistence'
  > &
    Partial<Pick<ScriptServiceOptions, 'builtinSources' | 'createWorkerPool' | 'persistence'>>,
): Promise<ScriptService> {
  return createService(libraries, {
    builtinSources: [],
    createWorkerPool: testScriptPool,
    persistence: createIndexedDbScriptPersistence(),
    ...options,
  })
}

/** 本用例的 App 级定义仓库。 */
let definitions: DefinitionRegistry

const getIndicatorDescriptor = (id: string) => definitions.getDescriptor(id)
const getRegisteredIndicatorDefinition = (id: string) => definitions.getDefinition(id)
const unregisterIndicator = (id: string) => definitions.unregister(id)

const source = `defineIndicator({ version: 2, name: 'ServiceAverage', position: 'sub',
  onBar() { const n = input.int(2); plot.Line((open + close) / n, 'average') } })`

/** 内置脚本逐条运行用例；label 只用于失败定位，缺少 name 时退回序号。 */
const builtinScriptCases = builtinScriptSources.map((builtinSource, index) => ({
  source: builtinSource,
  label: /name:\s*['"]([^'"]+)['"]/.exec(builtinSource)?.[1] ?? `#${index + 1}`,
}))

/** 内存持久化替身：与真实存储同契约，writable 用于模拟写入失败。 */
function createMemoryPersistence(options: { writable?: () => boolean } = {}) {
  let saved: ScriptWorkspace | null = null
  return {
    current: () => saved,
    persistence: {
      load: async () => saved,
      save: async (workspace: ScriptWorkspace) => {
        if (options.writable && !options.writable()) return false
        saved = workspace
        return true
      },
    } satisfies ScriptPersistence,
  }
}

vi.stubGlobal('Worker', undefined)

describe('ScriptService', () => {
  beforeEach(() => {
    definitions = createDefinitionRegistry()
  })
  it.each([false, true])(
    '直接运行草稿复用库与 Request，输出不注册或保存指标，失败后可重跑（trusted=%s）',
    async (trusted) => {
      const persistence = { load: async () => null, save: vi.fn(async () => true) }
      const scripts = await createScriptService(
        [
          {
            name: 'debugLibrary',
            source: `defineLibrary('debugLibrary', { value(n: number): number { return n + 1 } })`,
          },
        ],
        { definitions, persistence },
      )
      const bars = [{ time: 1, open: 10, high: 10, low: 10, close: 10, volume: 1 }]
      const market = {
        symbol: 'TEST',
      optionUnderlying: null,
      loadOptionLevels: async () => [],
      loadOptionVolHistory: async () => [],
      loadOptionHistorical: async () => [],
        loadBars: vi.fn(async () => bars),
      }
      const debugSource = `const lib = importLibrary('debugLibrary'); defineIndicator({ version: 2, name: 'DebugOnly', position: Position.sub, onBar() { const other = request.security(syminfo.tickerId, Timeframe.day, () => close); console.log(lib.value(other)); plot.Line(other, 'other') } })`
      let events: readonly LogEvent[] = []
      const unsubscribe = scripts.log.subscribe('debug-tab', (next) => {
        events = next
      })
      try {
        const options = { source: debugSource, trusted, logId: 'debug-tab', bars, market }
        await scripts.run(options)
        expect(events.map((event) => event.message)).toEqual(['11'])
        expect(market.loadBars).toHaveBeenCalledWith(
          expect.objectContaining({ symbol: 'TEST', timeframe: 'D' }),
          undefined,
        )
        expect(getIndicatorDescriptor('DebugOnly')).toBeUndefined()
        expect(scripts.list().some((item) => item.definition.name === 'DebugOnly')).toBe(false)
        expect(persistence.save).not.toHaveBeenCalled()
        await expect(
          scripts.run({
            ...options,
            source: debugSource.replace(
              'console.log(lib.value(other))',
              `console.log('before failure'); throw new Error('debug failed')`,
            ),
          }),
        ).rejects.toThrow('debug failed')
        expect(events.map((event) => event.message)).toContain('before failure')
        await scripts.run(options)
        expect(events.map((event) => event.message)).toEqual(['11'])
      } finally {
        unsubscribe()
        scripts.dispose()
      }
    },
  )

  // 同一用例串行启动真实 Worker，覆盖多轮编译、失败更新及持久化恢复。
  it('库依赖按顺序恢复、隔离私有变量，更新刷新指标并保留失败前的版本', async () => {
    const persistence = createIndexedDbScriptPersistence()
    const scripts = await createScriptService([], { definitions, persistence })
    const base = await scripts.create(
      `const helper = 2; defineLibrary('serviceBase', { scale(source: Series): Series { return ta.sma(source, helper) } })`,
    )
    const library = await scripts.create(
      `const helper = importLibrary('serviceBase'); defineLibrary('serviceStats', { smooth(source: Series): Series { return helper.scale(source) } })`,
    )
    const indicator = await scripts.create(
      `const stats = importLibrary('serviceStats'); defineIndicator({ version: 2, name: 'LibraryConsumer', position: Position.sub, onBar() { plot.Line(stats.smooth(close) + 1, 'smooth') } })`,
      true,
    )
    const bars = [2, 4, 8].map((close, timestamp) => ({
      timestamp,
      open: close,
      high: close,
      low: close,
      close,
    }))
    /** 通过图表正式计算入口检查依赖快照与序列当前值转换。 */
    async function values() {
      return (await getRegisteredIndicatorDefinition(indicator.id)!.runtime!.compute(bars, {})).series
    }
    expect(base.kind).toBe('library')
    expect(getIndicatorDescriptor(base.id)).toBeUndefined()
    expect(await values()).toMatchObject({
      plots: [{ data: [undefined, { value: 4 }, { value: 7 }] }],
    })
    await expect(scripts.remove(base.id, 1)).rejects.toThrow('仍被引用')
    await expect(
      scripts.update(
        base.id,
        `const stats = importLibrary('serviceStats'); defineLibrary('serviceBase', { scale: stats.smooth })`,
        1,
      ),
    ).rejects.toThrow('循环依赖')
    await expect(
      scripts.update(
        base.id,
        `throw new Error('库初始化失败'); defineLibrary('serviceBase', {})`,
        1,
      ),
    ).rejects.toThrow('库初始化失败')
    await expect(
      scripts.update(base.id, `defineLibrary('serviceBase', { other() { return 1 } })`, 1),
    ).rejects.toThrow('scale')
    expect(scripts.read(base.id)?.revision).toBe(1)
    const next = await scripts.update(base.id, base.source.replace('helper = 2', 'helper = 1'), 1)
    expect(await values()).toMatchObject({
      plots: [{ data: [{ value: 3 }, { value: 5 }, { value: 9 }] }],
    })
    unregisterIndicator(indicator.id)
    scripts.dispose()
    const restored = await createScriptService([], { definitions, persistence: createIndexedDbScriptPersistence() })
    try {
      expect(restored.read(base.id)).toEqual(next)
      expect(await values()).toMatchObject({
        plots: [{ data: [{ value: 3 }, { value: 5 }, { value: 9 }] }],
      })
      expect(restored.read(indicator.id)?.revision).toBe(indicator.revision + 1)
      await restored.remove(indicator.id, indicator.revision + 1)
      await restored.remove(library.id, library.revision)
      await restored.remove(base.id, next.revision)
    } finally {
      restored.dispose()
    }
  })
  it('文件夹持久化后随工作区恢复，文档只能落在已存在的目录', async () => {
    const { persistence } = createMemoryPersistence()
    const scripts = await createScriptService([], { definitions, persistence })
    try {
      await expect(scripts.createFolder({ kind: 'indicator', path: '策略/均线' })).rejects.toThrow(
        '文件夹不存在',
      )
      await scripts.createFolder({ kind: 'indicator', path: '策略' })
      await scripts.createFolder({ kind: 'indicator', path: '策略/均线' })
      expect(scripts.listFolders()).toEqual([
        { kind: 'indicator', path: '策略' },
        { kind: 'indicator', path: '策略/均线' },
      ])
      await expect(scripts.create(source, false, '不存在')).rejects.toThrow('文件夹不存在')
      const document = await scripts.create(
        source.replace('ServiceAverage', 'FolderAverage'),
        false,
        '策略/均线',
      )
      expect(document.folder).toBe('策略/均线')
      await expect(scripts.createFolder({ kind: 'indicator', path: '策略/均线' })).rejects.toThrow(
        '已存在',
      )
      await expect(scripts.createFolder({ kind: 'indicator', path: '策略//均线' })).rejects.toThrow(
        '文件夹名称无效',
      )
    } finally {
      scripts.dispose()
    }
    unregisterIndicator('FolderAverage')
    const restored = await createScriptService([], { definitions, persistence })
    try {
      expect(restored.listFolders()).toEqual([
        { kind: 'indicator', path: '策略' },
        { kind: 'indicator', path: '策略/均线' },
      ])
      expect(restored.read('FolderAverage')?.folder).toBe('策略/均线')
      await restored.remove('FolderAverage', 1)
    } finally {
      restored.dispose()
    }
  })

  it('createIndicator 只接受指标脚本，库脚本在写入前失败', async () => {
    const persistence = { load: async () => null, save: async () => true }
    const scripts = await createScriptService([], { definitions, persistence })
    try {
      await expect(
        scripts.createIndicator(
          `defineLibrary('agentLibrary', { value(n: number): number { return n } })`,
        ),
      ).rejects.toThrow('defineLibrary')
      expect(scripts.list().filter((document) => document.identity === 'user')).toEqual([])
      const document = await scripts.createIndicator(
        source.replace('ServiceAverage', 'AgentAverage'),
      )
      expect(document.kind).toBe('indicator')
      expect(document.definition.name).toBe('AgentAverage')
    } finally {
      scripts.dispose()
    }
    unregisterIndicator('AgentAverage')
  })

  it.each(['file', 'folder'])('blocks deletion of a referenced alert through its %s', async (kind) => {
    const memory = createMemoryPersistence()
    const referenced = new Set<string>()
    const scripts = await createScriptService([], { definitions,
      persistence: memory.persistence,
      isDefinitionReferenced: async (id) => referenced.has(id),
    })
    const folder = { kind: 'alert', path: 'Alerts' } as const
    await scripts.createFolder(folder)
    const alert = await scripts.create(`defineAlert({ version: 2, name: 'Referenced alert', frequency: 'all', onBar() { alert('event') } })`, false, folder.path)
    const remove = () => kind === 'file' ? scripts.remove(alert.id, alert.revision) : scripts.removeFolder(folder)
    try {
      referenced.add(alert.id)
      await expect(remove()).rejects.toThrow('脚本仍被警报引用')
      expect(scripts.read(alert.id)).toEqual(alert)
      expect(memory.current()?.scripts.map(({ id }) => id)).toContain(alert.id)
      referenced.delete(alert.id)
      await remove()
      expect(scripts.read(alert.id)).toBeUndefined()
    } finally {
      scripts.dispose()
    }
  })

  it('删除文件夹级联删除内容，目录外仍引用的库阻止删除', async () => {
    const { persistence } = createMemoryPersistence()
    const scripts = await createScriptService([], { definitions, persistence })
    try {
      await scripts.createFolder({ kind: 'library', path: '工具' })
      const library = await scripts.create(
        `defineLibrary('folderLibrary', { value(): number { return 1 } })`,
        true,
        '工具',
      )
      const consumer = await scripts.create(
        `const tools = importLibrary('folderLibrary'); defineIndicator({ version: 2, name: 'FolderConsumer', position: Position.sub, onBar() { plot.Line(tools.value(), 'v') } })`,
        true,
      )
      await expect(scripts.removeFolder({ kind: 'library', path: '工具' })).rejects.toThrow(
        '仍被引用',
      )
      expect(scripts.read(library.id)).toBeDefined()
      await scripts.remove(consumer.id, consumer.revision)
      expect(await scripts.removeFolder({ kind: 'library', path: '工具' })).toEqual({
        documentIds: [library.id],
        folders: [{ kind: 'library', path: '工具' }],
      })
      expect(scripts.listFolders()).toEqual([])
      expect(scripts.read(library.id)).toBeUndefined()
    } finally {
      scripts.dispose()
    }
  })

  it('目录操作先提交持久化，失败保留原目录与文档，成功返回实际删除范围', async () => {
    let writable = true
    const memory = createMemoryPersistence({ writable: () => writable })
    const scripts = await createScriptService([], { definitions, persistence: memory.persistence })
    try {
      await scripts.createFolder({ kind: 'library', path: '工具' })
      await scripts.createFolder({ kind: 'library', path: '工具/计算' })
      const document = await scripts.create(
        `defineLibrary('transactionLibrary', { value(): number { return 1 } })`,
        false,
        '工具/计算',
      )
      const before = memory.current()
      const beforeFolders = scripts.listFolders()
      writable = false
      await expect(scripts.createFolder({ kind: 'library', path: '新目录' })).rejects.toThrow(
        '保存失败',
      )
      await expect(scripts.removeFolder({ kind: 'library', path: '工具' })).rejects.toThrow(
        '保存失败',
      )
      expect(memory.current()).toBe(before)
      expect(scripts.listFolders()).toEqual(beforeFolders)
      expect(scripts.read(document.id)).toEqual(document)
      writable = true
      const result = await scripts.removeFolder({ kind: 'library', path: '工具' })
      expect(result).toEqual({ documentIds: [document.id], folders: beforeFolders })
      expect(scripts.listFolders()).toEqual([])
      expect(scripts.read(document.id)).toBeUndefined()
    } finally {
      scripts.dispose()
    }
  })

  it('内置脚本使用原生引擎，用户保存信任选择后切换实际执行后端', async () => {
    const engineSource = `defineIndicator({ version: 2, name: 'ServiceEngine', position: 'main', onBar() { plot.Line(typeof WebAssembly === 'object' ? 1 : 0, 'native') } })`
    const scripts = await createScriptService([], { definitions, builtinSources: [engineSource] })
    const bars = [{ timestamp: 1, open: 1, high: 1, low: 1, close: 1 }]
    /** 从正式注册入口计算，验证注册属性传到了 Worker。 */
    async function compute(id: string) {
      return (await getRegisteredIndicatorDefinition(id)!.runtime!.compute(bars, {})).series
    }
    try {
      expect(await compute('ServiceEngine')).toMatchObject({ plots: [{ data: [{ value: 1 }] }] })
      const created = await scripts.create(engineSource.replace('ServiceEngine', 'UserEngine'))
      expect(await compute(created.id)).toMatchObject({ plots: [{ data: [{ value: 0 }] }] })
      const trusted = await scripts.update(created.id, created.source, created.revision, true)
      expect(await compute(created.id)).toMatchObject({ plots: [{ data: [{ value: 1 }] }] })
      const revoked = await scripts.update(trusted.id, trusted.source, trusted.revision, false)
      expect(await compute(created.id)).toMatchObject({ plots: [{ data: [{ value: 0 }] }] })
      await scripts.remove(revoked.id, revoked.revision)
      const library = await scripts.create(
        `defineLibrary('engineLibrary', { value(): number { return 1 } })`,
      )
      const consumer = await scripts.create(
        `const library = importLibrary('engineLibrary'); defineIndicator({ version: 2, name: 'LibraryEngine', position: Position.main, onBar() { plot.Line(typeof globalThis === 'object' && 'WebAssembly' in globalThis ? library.value() : 0, 'native') } })`,
        true,
      )
      expect(await compute(consumer.id)).toMatchObject({ plots: [{ data: [{ value: 0 }] }] })
      const trustedLibrary = await scripts.update(
        library.id,
        library.source,
        library.revision,
        true,
      )
      expect(await compute(consumer.id)).toMatchObject({ plots: [{ data: [{ value: 1 }] }] })
      const changedLibrary = await scripts.update(
        library.id,
        library.source.replace('return 1', 'return 2'),
        trustedLibrary.revision,
      )
      expect(await compute(consumer.id)).toMatchObject({ plots: [{ data: [{ value: 0 }] }] })
      await scripts.remove(consumer.id, scripts.read(consumer.id)!.revision)
      await scripts.remove(library.id, changedLibrary.revision)
    } finally {
      scripts.dispose()
    }
  })

  it('注册计算端口实际返回 Worker Promise，销毁后计算明确失败', async () => {
    const scripts = await createScriptService([], { definitions })
    const document = await scripts.create(source.replace('ServiceAverage', 'WorkerAverage'))
    const runtime = getRegisteredIndicatorDefinition(document.id)!.runtime!
    const result = runtime.compute([{ timestamp: 1, open: 10, high: 20, low: 10, close: 20 }], {
      n: 2,
    })
    await expect(result).resolves.toMatchObject({
      series: { plots: [{ id: 'average', data: [{ value: 15 }] }] },
    })
    await scripts.remove(document.id, document.revision)
    scripts.dispose()
    await expect(runtime.compute([], { n: 2 })).rejects.toThrow('已销毁')
  })

  it('信任标记随注册快照持久化，恢复后仍可显式撤销', async () => {
    const persistence = createIndexedDbScriptPersistence()
    const scripts = await createScriptService([], { definitions, persistence })
    const initial = await scripts.create(source.replace('ServiceAverage', 'TrustedAverage'), true)
    expect(initial.trusted).toBe(true)
    expect(getRegisteredIndicatorDefinition(initial.id)?.document?.trusted).toBe(true)
    expect((await persistence.load())?.scripts ?? []).toContainEqual({
      id: initial.id,
      source: initial.source,
      revision: 1,
      trusted: true,
      folder: '',
    })
    unregisterIndicator(initial.id)
    const restored = await createScriptService([], { definitions, persistence })
    expect(restored.read(initial.id)).toEqual(initial)
    const revoked = await restored.update(initial.id, initial.source, 1, false)
    expect(revoked.trusted).toBe(false)
    expect(getRegisteredIndicatorDefinition(initial.id)?.document?.trusted).toBe(false)
    expect((await persistence.load())?.scripts ?? []).toContainEqual({
      id: initial.id,
      source: initial.source,
      revision: 2,
      trusted: false,
      folder: '',
    })
    await expect(restored.update(initial.id, initial.source, 1, true)).rejects.toThrow('重新打开')
    expect(restored.read(initial.id)?.trusted).toBe(false)
    await restored.remove(initial.id, 2)
  })

  describe('内置脚本自动发现', () => {
    let persistence: ReturnType<typeof createIndexedDbScriptPersistence>
    let scripts: Awaited<ReturnType<typeof createScriptService>>
    let saved: unknown
    let builtinDefinitions: DefinitionRegistry

    const data = Array.from({ length: 50 }, (_, index) => ({
      timestamp: Date.UTC(2026, 0, 5) + index * 60_000,
      open: 100 + index,
      high: 102 + index,
      low: 98 + index,
      close: 101 + index,
      volume: 100,
    }))
    const market: IndicatorMarketContext = {
      symbol: 'TEST',
      optionUnderlying: null,
      loadOptionLevels: async () => [],
      loadOptionVolHistory: async () => [],
      loadOptionHistorical: async () => [],
      time: { period: '1', session: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] } },
      loadBars: async () => data.map(({ timestamp, ...bar }) => ({ time: timestamp, ...bar })),
    }

    beforeAll(async () => {
      persistence = createIndexedDbScriptPersistence()
      saved = await persistence.load()
      builtinDefinitions = createDefinitionRegistry()
      scripts = await createScriptService([], { definitions: builtinDefinitions,
        builtinSources: builtinScriptSources,
        persistence,
      })
    })

    afterAll(() => {
      scripts.dispose()
    })

    it('全部内置脚本注册为 builtin、默认受信任，且不写入持久化', async () => {
      for (const builtinSource of builtinScriptSources) {
        const definition = scripts
          .list()
          .find((document) => document.source === builtinSource)!.definition
        expect(builtinDefinitions.getDefinition(definition.name)?.document).toMatchObject({
          identity: 'builtin',
          source: builtinSource,
        })
        expect(scripts.read(definition.name)?.identity).toBe('builtin')
        // 内置脚本随包发布，默认受信任。
        expect(scripts.read(definition.name)?.trusted).toBe(true)
      }
      expect(await persistence.load()).toEqual(saved)
    })

    it.each(builtinScriptCases)(
      '$label 可运行并产出 plots/fills',
      async ({ source: builtinSource }) => {
        const definition = scripts
          .list()
          .find((document) => document.source === builtinSource)!.definition
        const metadata = builtinDefinitions.getDefinition(definition.name)
        const output = await metadata?.runtime?.compute(
          data,
          metadata.runtime.defaultInputs,
          market,
        )
        expect(output?.series).toMatchObject({ plots: expect.any(Array), fills: expect.any(Array) })
      },
    )
  })

  it('用户源码和版本从 IndexedDB 恢复，删除后不再恢复', async () => {
    const scripts = await createScriptService([], { definitions })
    await expect(scripts.create(source.replace('ServiceAverage', '!!!'))).rejects.toThrow(
      '脚本名称',
    )
    const initial = await scripts.create(source.replace('ServiceAverage', 'PersistedAverage'))
    const next = await scripts.update(
      initial.id,
      initial.source
        .replace('PersistedAverage', 'RenamedPersistedAverage')
        .replace('input.int(2)', 'input.int(6)'),
      1,
    )
    expect(next.id).toBe(initial.id)
    const reusedName = await scripts.create(initial.source)
    expect(reusedName.id).not.toBe(initial.id)
    await scripts.remove(reusedName.id, reusedName.revision)
    // 清除运行定义模拟页面刷新，保留真实 IndexedDB 数据。
    unregisterIndicator(next.id)
    const restored = await createScriptService([], { definitions })
    expect(restored.read(next.id)).toEqual(next)
    await restored.remove(next.id, next.revision)
    expect((await createScriptService([], { definitions })).read(next.id)).toBeUndefined()
  })

  it('保存失败不发布源码，排队的过期提交不能覆盖成功提交', async () => {
    const persistence = createIndexedDbScriptPersistence()
    const definitions = createDefinitionRegistry()
    const scripts = await createScriptService([], { definitions, persistence })
    const initial = await scripts.create(source.replace('ServiceAverage', 'FailedSaveAverage'))
    const failed = await createScriptService([], { definitions,
      persistence: {
        load: async () => null,
        save: async () => {
          throw new Error('磁盘写入失败')
        },
      },
    })
    await expect(
      failed.update(initial.id, initial.source.replace('FailedSaveAverage', 'FailedRename'), 1),
    ).rejects.toThrow('磁盘写入失败')
    expect(scripts.read(initial.id)).toEqual(initial)
    await expect(
      definitions.getDefinition(initial.id)!.runtime!.compute(
        [{ timestamp: 1, open: 10, high: 20, low: 10, close: 20 }],
        { n: 2 },
      ),
    ).resolves.toMatchObject({ series: { plots: [{ id: 'average', data: [{ value: 15 }] }] } })
    expect(definitions.getDescriptor('FailedRename')).toBeUndefined()
    expect((await persistence.load())?.scripts ?? []).toContainEqual({
      id: initial.id,
      source: initial.source,
      revision: initial.revision,
      trusted: false,
      folder: '',
    })
    const results = await Promise.allSettled([
      scripts.update(initial.id, initial.source.replace('input.int(2)', 'input.int(4)'), 1),
      scripts.update(initial.id, initial.source.replace('input.int(2)', 'input.int(9)'), 1),
    ])
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
    await scripts.remove(initial.id, 2)
  })

  it('内置脚本只读且不写入用户存储', async () => {
    const { persistence } = createMemoryPersistence()
    const scripts = await createScriptService([], { definitions,
      builtinSources: [source.replace('ServiceAverage', 'BuiltinAverage')],
      persistence,
    })
    const builtin = scripts.read('BuiltinAverage')!
    expect(builtin.identity).toBe('builtin')
    await expect(scripts.update(builtin.id, builtin.source, 1)).rejects.toThrow('内置脚本只读')
    await expect(scripts.remove(builtin.id, 1)).rejects.toThrow('内置脚本只读')
    expect(() => unregisterIndicator(builtin.id)).toThrow()
    expect(await persistence.load()).toBeNull()
  })

  it('单个快照完成 CRUD，更新不新增身份，过期版本或错误源码不覆盖', async () => {
    const scripts = await createScriptService([], { definitions })
    const initial = await scripts.create(source)
    expect(initial.revision).toBe(1)
    expect(scripts.read(initial.id)).toEqual(initial)
    await expect(scripts.create(source)).rejects.toThrow()
    const occupied = await scripts.create(source.replace('ServiceAverage', 'OccupiedAverage'))
    await expect(scripts.update(initial.id, occupied.source, initial.revision)).rejects.toThrow(
      '脚本名称已存在',
    )
    expect(scripts.read(initial.id)).toEqual(initial)
    await scripts.remove(occupied.id, occupied.revision)
    const next = await scripts.update(initial.id, source.replace('input.int(2)', 'input.int(4)'), 1)
    expect(next.revision).toBe(2)
    expect(getIndicatorDescriptor(initial.id)?.defaultInputs).toEqual({ n: 4 })
    expect(getRegisteredIndicatorDefinition(initial.id)?.document?.source).toBe(next.source)
    await expect(scripts.update(initial.id, source, 1)).rejects.toThrow('重新打开')
    await expect(scripts.update(initial.id, 'defineIndicator(', 2)).rejects.toThrow()
    expect(scripts.read(initial.id)).toEqual(next)
    const bars = [{ timestamp: 1, open: 10, high: 20, low: 10, close: 20 }]
    expect(
      await getRegisteredIndicatorDefinition(initial.id)?.runtime?.compute(bars, { n: 4 }),
    ).toMatchObject({
      series: { plots: [{ id: 'average', data: [{ value: 7.5 }] }] },
    })
    expect(scripts.list().map((document) => document.id)).toContain(initial.id)
    await scripts.remove(initial.id, 2)
    expect(scripts.read(initial.id)).toBeUndefined()
    expect(getIndicatorDescriptor(initial.id)).toBeUndefined()
  })
})
