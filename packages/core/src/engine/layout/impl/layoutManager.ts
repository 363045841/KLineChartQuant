// 布局管理领域入口：具名文档与自动保存偏好统一存为一份归档，列表按文档创建顺序稳定输出。
import {
  createIndexedDbDocumentStore,
  type DocumentStore,
} from '../../../foundation/persistence/index.js'
import { asReadonlySignal, batch, createSignal } from '../../../foundation/reactivity/signal.js'
import { isDurableDrawingTool } from '../../drawing/index.js'
import {
  CHART_DOCUMENT_VERSION,
  type LayoutApi,
  type LayoutArchive,
  type LayoutDocument,
  type LayoutSummary,
  type NamedLayoutDocument,
} from '../types.js'
import { migrateLegacyLayoutArchive } from './layoutArchiveMigration.js'
import { chartDocumentDatabase } from './layoutDatabase.js'
import { DEFAULT_LAYOUT_ID, DEFAULT_LAYOUT_NAME } from './layoutDefaults.js'

const AUTO_SAVE_DEBOUNCE_MS = 600
/** 高频来源（视口滚动、缩放）静止多久后再比较配置。 */
const COALESCED_CHECK_IDLE_MS = 250

/** 判断值是否为普通对象（排除 null 与数组）。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 百分比基准：自动无值，手动必须是有限非零数值。 */
function isAxisBase(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.mode === 'auto') return true
  return (
    value.mode === 'manual' &&
    typeof value.value === 'number' &&
    Number.isFinite(value.value) &&
    value.value !== 0
  )
}

/** 刻度配置：只有百分比携带基准。 */
function isAxisScale(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.type === 'linear' || value.type === 'log') return true
  return value.type === 'percent' && isAxisBase(value.base)
}

/** 对比布局需要品种路由及退出时恢复的刻度。 */
function isComparison(value: unknown): boolean {
  return (
    isRecord(value) &&
    isAxisScale(value.previousScale) &&
    Array.isArray(value.specs) &&
    value.specs.length > 0 &&
    value.specs.every((spec: unknown) => {
      if (!isRecord(spec) || !isRecord(spec.instrument)) return false
      const instrument = spec.instrument
      return (
        typeof instrument.id === 'string' &&
        typeof instrument.source === 'string' &&
        typeof instrument.symbol === 'string' &&
        typeof instrument.name === 'string' &&
        typeof instrument.instrumentType === 'string' &&
        typeof instrument.exchange === 'string' &&
        isRecord(instrument.capabilities)
      )
    })
  )
}

/** 范围配置：手动必须给出范围；null 表示等待首帧回填。 */
function isAxisRange(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.mode === 'all' || value.mode === 'bars' || value.mode === 'ratio') return true
  if (value.mode !== 'manual') return false
  if (value.range === null) return true
  return (
    isRecord(value.range) &&
    typeof value.range.minPrice === 'number' &&
    typeof value.range.maxPrice === 'number' &&
    Number.isFinite(value.range.minPrice) &&
    Number.isFinite(value.range.maxPrice) &&
    value.range.minPrice <= value.range.maxPrice
  )
}

/** 单条轴的完整配置校验；不完整或非法组合在存储边界被拒绝。 */
function isAxisConfig(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.side === 'left' || value.side === 'right') &&
    isAxisScale(value.scale) &&
    isAxisRange(value.range)
  )
}

/** 工作区必须是新结构：实例数组、pane 数组与完整轴配置记录。 */
function isWorkspace(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.instances) &&
    Array.isArray(value.paneSpecs) &&
    isRecord(value.axes) &&
    Object.entries(value.axes).every(
      ([axisId, config]) => axisId.startsWith('axis:') && isAxisConfig(config),
    )
  )
}

/** 工具栏快照必须能被 Kernel 直接接受；未知工具在这里拒绝。 */
function isInteraction(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.tool === 'string' &&
    isDurableDrawingTool(value.tool) &&
    isRecord(value.groupMemory) &&
    (value.magnetMode === 'off' || value.magnetMode === 'weak' || value.magnetMode === 'strong') &&
    typeof value.continuousDrawing === 'boolean' &&
    typeof value.globalDrawingLock === 'boolean'
  )
}

/** 具名文档的结构校验：版本、工作区、轴覆盖与交互快照。 */
function isNamedLayoutDocument(value: unknown): value is NamedLayoutDocument {
  return (
    isRecord(value) &&
    value.version === CHART_DOCUMENT_VERSION &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isRecord(value.workspaces) &&
    isWorkspace(value.workspaces.kline) &&
    isWorkspace(value.workspaces.timeshare) &&
    (value.comparison === undefined || isComparison(value.comparison)) &&
    isInteraction(value.interaction)
  )
}

/** 归档存储校验：只接受结构完整的文档，其余内容明确拒绝。 */
function decodeArchive(value: unknown): LayoutArchive | null {
  if (
    !isRecord(value) ||
    typeof value.activeId !== 'string' ||
    typeof value.autoSave !== 'boolean' ||
    !isRecord(value.documents)
  )
    return null
  const documents: Record<string, NamedLayoutDocument> = {}
  for (const [id, raw] of Object.entries(value.documents)) {
    if (!isNamedLayoutDocument(raw) || raw.id !== id) return null
    documents[id] = raw
  }
  if (!Object.hasOwn(documents, DEFAULT_LAYOUT_ID) || !Object.hasOwn(documents, value.activeId)) {
    return null
  }
  return { documents, activeId: value.activeId, autoSave: value.autoSave }
}

/** 布局名在存储前拒绝空白；与界面的校验文案保持一致。 */
function requireName(name: string): string {
  const result = name.trim()
  if (!result) throw new Error('布局名称不能为空')
  return result
}

export class LayoutManager implements LayoutApi {
  private readonly archiveStore: DocumentStore<LayoutArchive>
  private archive: LayoutArchive = {
    documents: {},
    activeId: DEFAULT_LAYOUT_ID,
    autoSave: true,
  }
  private readonly layoutSignal = createSignal<ReadonlyArray<LayoutSummary>>([])
  private readonly activeSignal = createSignal(DEFAULT_LAYOUT_ID)
  private readonly autoSaveSignal = createSignal(true)
  private readonly dirtySignal = createSignal(false)
  private readonly errorSignal = createSignal<string | null>(null)
  private timer: ReturnType<typeof setTimeout> | undefined
  private coalescedTimer: ReturnType<typeof setTimeout> | undefined
  /** 最近一次高频变化的时间；检查触发时据此判断是否已经静止。 */
  private coalescedAt = 0
  private applying = false
  private disposed = false
  private lastConfiguration = ''
  /** 归档已读取并发布布局列表；与图表是否完成回填无关。 */
  private archiveReady = false
  /** 图表已与活动布局对齐；未对齐时禁止自动保存，避免覆盖已存布局。 */
  private loaded = false
  private queue: Promise<unknown> = Promise.resolve()
  readonly layouts = asReadonlySignal(this.layoutSignal)
  readonly activeLayoutId = asReadonlySignal(this.activeSignal)
  readonly layoutAutoSave = asReadonlySignal(this.autoSaveSignal)
  readonly layoutDirty = asReadonlySignal(this.dirtySignal)
  readonly layoutSaveError = asReadonlySignal(this.errorSignal)

  /** 注册布局原子恢复端口；构造函数只保存第二层运行时状态。 */
  constructor(
    private readonly dependencies: {
      exportLayout(): LayoutDocument
      /** 只提交图表状态；数据、视口与实时流由图表层异步补齐。 */
      applyLayout(document: LayoutDocument): void
      captureCurrentView?(): void
      createLayout(): LayoutDocument
    },
    /**
     * `restore: false` 时归档只作为手动保存/切换的仓库：
     * 读取但不把活动布局应用到图表，避免每次启动或标签切换产生意外覆盖。
     */
    private readonly options: { restore?: boolean; storageId?: string } = {},
  ) {
    this.archiveStore = createIndexedDbDocumentStore<LayoutArchive>({
      database: chartDocumentDatabase,
      storeName: 'layouts',
      // 每个工作区独立占用自己的归档键，避免跨工作区写入覆盖。
      key: options.storageId === undefined ? 'documents' : ['documents', options.storageId],
      codec: { decode: (value) => decodeArchive(value), encode: (value) => value },
    })
    globalThis.addEventListener?.('pagehide', this.onPageHide)
  }

  // ── 状态判断 ──

  /** 是否应把当前配置写回活动布局：已加载、允许自动保存且未销毁。 */
  private shouldAutoSave(): boolean {
    return this.loaded && this.archive.autoSave && !this.disposed
  }

  /** 当前配置的稳定字符串，用于判断是否真的发生了变更。 */
  private currentConfiguration(): string {
    return JSON.stringify(this.exportLayout())
  }

  /** 把当前配置记为干净基线；恢复到干净状态后调用。 */
  private markClean(): void {
    this.lastConfiguration = this.currentConfiguration()
    this.dirtySignal.set(false)
  }

  /** 把未知错误转成简短的界面可读错误信号。 */
  private reportError(error: unknown, fallback: string): void {
    this.errorSignal.set(error instanceof Error ? error.message : fallback)
  }

  // ── 归档读写 ──

  /**
   * 在单个事务内基于内存快照更新归档，应用变更后再把结果发布回内存。
   *
   * 读取失败或归档缺失时直接失败，数据层保持原状，而不是生成空快照。
   */
  private async updateArchive(
    change: (current: LayoutArchive) => LayoutArchive,
  ): Promise<LayoutArchive> {
    const next = await this.archiveStore.update((current) => {
      if (!current) throw new Error('布局归档尚未初始化')
      return change(current)
    })
    this.archive = next
    this.errorSignal.set(null)
    this.publish()
    return next
  }

  /** 只发布归档摘要；文档创建顺序稳定，不因切换活动文档改变列表位置。 */
  private publish(): void {
    const { documents, activeId, autoSave } = this.archive
    const layouts = Object.freeze(
      Object.entries(documents).map(([id, document]) =>
        Object.freeze({
          id,
          name: document.name,
          deletable: id !== DEFAULT_LAYOUT_ID && id !== activeId,
        }),
      ),
    )
    batch(() => {
      this.layoutSignal.set(layouts)
      this.activeSignal.set(activeId)
      this.autoSaveSignal.set(autoSave)
    })
  }

  /** 找不到文档时明确失败，不静默退回默认文档。 */
  private requireDocument(id: string): NamedLayoutDocument {
    const document = this.archive.documents[id]
    if (!document) throw new Error('布局不存在')
    return document
  }

  /** 串行化归档操作；单次失败不阻断后续操作。 */
  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation)
    this.queue = result.catch(() => undefined)
    return result
  }

  // ── 生命周期 ──

  /** 页面离开时补写自动保存。 */
  private readonly onPageHide = (): void => {
    this.flushCoalescedAutoSave()
    if (!this.shouldAutoSave()) return
    void this.run(() => this.saveActive()).catch((error: unknown) =>
      this.reportError(error, '自动保存失败'),
    )
  }

  /** 释放计时器，并补写已开启的自动保存。 */
  async dispose(): Promise<void> {
    this.flushCoalescedAutoSave()
    clearTimeout(this.timer)
    globalThis.removeEventListener?.('pagehide', this.onPageHide)
    try {
      await this.run(async () => {
        if (this.shouldAutoSave()) await this.saveActive()
      })
    } finally {
      this.disposed = true
      await this.archiveStore.dispose()
    }
  }

  // ── 布局操作 ──

  /** 返回当前图表的文档快照。 */
  exportLayout(): LayoutDocument {
    return this.dependencies.exportLayout()
  }

  /** 把文档恢复到图表；用于恢复或重载，文档由调用方或索引提供。 */
  async applyLayout(input: LayoutDocument): Promise<void> {
    this.applySnapshot(input)
    this.loaded = true
  }

  /** 只提交图表状态；数据准备不属于布局切换，不能阻塞这里。 */
  private applySnapshot(document: LayoutDocument): void {
    this.applying = true
    try {
      this.dependencies.applyLayout(structuredClone(document))
    } finally {
      this.applying = false
    }
  }

  /**
   * 首次加载归档：补齐默认文档并发布布局列表，不负责回填图表。
   *
   * @returns 需要回填图表的活动布局；新建归档、关闭恢复或已就绪时为 null。
   */
  private async load(): Promise<NamedLayoutDocument | null> {
    if (this.archiveReady) return null
    const stored = await this.archiveStore.read()
    if (stored) this.archive = stored
    else {
      this.archive = await this.archiveStore.update((current) => {
        if (current) return current
        const snapshot = this.exportLayout()
        return {
          documents: {
            [DEFAULT_LAYOUT_ID]: { ...snapshot, id: DEFAULT_LAYOUT_ID, name: DEFAULT_LAYOUT_NAME },
          },
          activeId: DEFAULT_LAYOUT_ID,
          autoSave: true,
        }
      })
    }
    this.archiveReady = true
    this.publish()
    if (this.options.restore === false || !stored) {
      this.markClean()
      return null
    }
    return this.requireDocument(this.archive.activeId)
  }

  /**
   * 启动时恢复上次使用的归档。
   *
   * 状态回填失败保持自动保存关闭，并向界面报告。
   */
  initialize(): Promise<void> {
    return this.run(async () => {
      await this.migrateLegacyArchive()
      const active = await this.load()
      if (!active) {
        this.loaded = true
        return
      }
      this.applySnapshot(active)
      this.loaded = true
      this.markClean()
    }).catch((error: unknown) => this.reportError(error, '布局读取失败'))
  }

  /**
   * 旧 v8 / v1 归档一次性翻译成 v2，写进当前库。
   *
   * 迁移失败不阻断启动：旧记录保留，当前库没有 v2 时由 load 创建默认归档。
   */
  private async migrateLegacyArchive(): Promise<void> {
    try {
      await migrateLegacyLayoutArchive({
        target: this.archiveStore,
        ...(this.options.storageId === undefined ? {} : { storageId: this.options.storageId }),
        report: (error) => this.reportError(error, '旧布局迁移失败'),
      })
    } catch (error) {
      this.reportError(error, '旧布局迁移失败')
    }
  }

  /** 配置按防抖写回，品种切换立即入队，缩短窗口移交前的保存间隔。 */
  scheduleAutoSave(immediate = false): void {
    if (this.applying || this.disposed) return
    const configuration = this.currentConfiguration()
    if (configuration === this.lastConfiguration) return
    this.lastConfiguration = configuration
    this.dirtySignal.set(true)
    if (!this.shouldAutoSave()) return
    clearTimeout(this.timer)
    const save = () => {
      this.timer = undefined
      void this.run(() => this.saveActive()).catch((error: unknown) =>
        this.reportError(error, '自动保存失败'),
      )
    }
    if (immediate) save()
    else this.timer = setTimeout(save, AUTO_SAVE_DEBOUNCE_MS)
  }

  /**
   * 高频来源（视口滚动、缩放）的合并保存：只记录触发时间，避免每帧比较一次配置。
   *
   * 每帧都 clear + set 计时器会造成多余唤醒；这里只在第一次变化时排队检查，已经排队的
   * 检查在剩余时间内继续等待，静止期间定时器不重复触发，每轮静止只触发一次。
   */
  scheduleCoalescedAutoSave(): void {
    if (this.applying || this.disposed) return
    this.coalescedAt = Date.now()
    if (this.coalescedTimer !== undefined) return
    this.armCoalescedCheck(COALESCED_CHECK_IDLE_MS)
  }

  /** 排队一次静止检查；检查到期时若仍在变化，只补齐剩余时间，不重置周期。 */
  private armCoalescedCheck(delay: number): void {
    this.coalescedTimer = setTimeout(() => {
      const remaining = COALESCED_CHECK_IDLE_MS - (Date.now() - this.coalescedAt)
      if (remaining > 0) {
        this.armCoalescedCheck(remaining)
        return
      }
      this.coalescedTimer = undefined
      this.scheduleAutoSave()
    }, delay)
  }

  /** 立即执行尚未到期的合并检查。 */
  private flushCoalescedAutoSave(): void {
    if (this.coalescedTimer === undefined) return
    clearTimeout(this.coalescedTimer)
    this.coalescedTimer = undefined
    this.scheduleAutoSave()
  }

  /** 切换前先把当前快照写入归档，避免切换期间丢失最后一次修改。 */
  private async saveActive(): Promise<void> {
    this.flushCoalescedAutoSave()
    clearTimeout(this.timer)
    this.timer = undefined
    if (!this.dirtySignal.peek()) return
    this.dependencies.captureCurrentView?.()
    const snapshot = this.exportLayout()
    const targetId = this.archive.activeId
    await this.updateArchive((current) => {
      const target = current.documents[targetId]
      if (!target) throw new Error('布局不存在')
      return {
        ...current,
        documents: {
          ...current.documents,
          [targetId]: { ...snapshot, id: target.id, name: target.name },
        },
      }
    })
    // 保存期间若有新的变更，继续标记为脏，并再排一次保存。
    if (this.currentConfiguration() === JSON.stringify(snapshot)) this.dirtySignal.set(false)
    else this.scheduleAutoSave()
  }

  /** 查询所有布局，同时初始化默认归档。 */
  listLayouts(): Promise<ReadonlyArray<LayoutSummary>> {
    return this.run(async () => {
      await this.load()
      return this.layouts.peek()
    })
  }

  /** 保存当前图表；带 id 时覆盖指定归档，否则生成新状态并新建归档文档。 */
  saveLayout(input: { name: string; id?: string }): Promise<string> {
    return this.run(async () => {
      await this.load()
      const id = input.id ?? crypto.randomUUID()
      const name = requireName(input.name)
      this.dependencies.captureCurrentView?.()
      const snapshot = this.exportLayout()
      await this.updateArchive((current) => {
        if (input.id && !current.documents[input.id]) throw new Error('布局不存在')
        return {
          ...current,
          documents: { ...current.documents, [id]: { ...snapshot, id, name } },
          activeId: id,
        }
      })
      this.markClean()
      this.loaded = true
      return id
    })
  }

  /** 切换到已保存的图表配置；恢复失败时保留当前数据。 */
  switchLayout(input: { id: string }): Promise<void> {
    return this.run(async () => {
      await this.load()
      if (this.shouldAutoSave()) await this.saveActive()
      clearTimeout(this.timer)
      const previous = this.exportLayout()
      const next = this.requireDocument(input.id)
      this.applySnapshot(next)
      try {
        await this.updateArchive((current) => {
          if (!current.documents[input.id]) throw new Error('布局不存在')
          return { ...current, activeId: input.id }
        })
      } catch (error) {
        this.applySnapshot(previous)
        throw error
      }
      this.markClean()
      this.loaded = true
    })
  }

  /** 修改归档名称。 */
  renameLayout(input: { id: string; name: string }): Promise<void> {
    return this.run(async () => {
      await this.load()
      const name = requireName(input.name)
      await this.updateArchive((current) => {
        const target = current.documents[input.id]
        if (!target) throw new Error('布局不存在')
        return {
          ...current,
          documents: { ...current.documents, [input.id]: { ...target, name } },
        }
      })
    })
  }

  /** 复制已保存的文档，不改变当前图表状态。 */
  duplicateLayout(input: { id: string; name: string }): Promise<string> {
    return this.run(async () => {
      await this.load()
      const id = crypto.randomUUID()
      const name = requireName(input.name)
      const activeSnapshot = input.id === this.archive.activeId ? this.exportLayout() : null
      await this.updateArchive((current) => {
        const source = activeSnapshot ?? current.documents[input.id]
        if (!source) throw new Error('布局不存在')
        return {
          ...current,
          documents: { ...current.documents, [id]: { ...source, id, name } },
        }
      })
      return id
    })
  }

  /** 删除非当前布局且非默认布局的归档。 */
  deleteLayout(input: { id: string }): Promise<void> {
    return this.run(async () => {
      await this.load()
      await this.updateArchive((current) => {
        if (!current.documents[input.id]) throw new Error('布局不存在')
        if (input.id === DEFAULT_LAYOUT_ID || input.id === current.activeId)
          throw new Error('默认布局和当前布局不能删除')
        const documents = { ...current.documents }
        delete documents[input.id]
        return { ...current, documents }
      })
    })
  }

  /** 用用户指定的全新布局，并切换过去。 */
  createLayout(input: { name: string }): Promise<string> {
    return this.run(async () => {
      await this.load()
      if (this.shouldAutoSave()) await this.saveActive()
      const id = crypto.randomUUID()
      const document = { ...this.dependencies.createLayout(), id, name: requireName(input.name) }
      await this.updateArchive((current) => ({
        ...current,
        documents: { ...current.documents, [id]: document },
        activeId: id,
      }))
      this.applySnapshot(document)
      this.markClean()
      this.loaded = true
      return id
    })
  }

  /** 自动保存偏好与归档存在同一存储，随归档一起更新。 */
  setLayoutAutoSave(input: { enabled: boolean }): Promise<void> {
    return this.run(async () => {
      await this.load()
      clearTimeout(this.timer)
      await this.updateArchive((current) => ({ ...current, autoSave: input.enabled }))
      if (this.shouldAutoSave()) await this.saveActive()
    })
  }
}
