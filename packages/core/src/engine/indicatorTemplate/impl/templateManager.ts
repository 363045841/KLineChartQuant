/**
 * 指标模板管理：把具名指标组合统一存成一份归档，列表按写入顺序稳定输出。
 *
 * @remarks
 * 与布局管理共用同一套归档语义：模板只描述「有哪些指标」及其参数，不记录图表上
 * 是什么样；合并、排序与恢复都在模板层完成，避免用户预期被底层顺序打乱。
 * 所有写入串行执行，并发不会互相覆盖；保存失败不阻塞图表的其他写入。
 */

import {
  createIndexedDbDocumentStore,
  type DocumentStore,
  scopedPersistenceName,
} from '@/foundation/persistence/index.js'
import {
  asReadonlySignal,
  batch,
  computed,
  createSignal,
  type ReadonlySignal,
} from '../../../foundation/reactivity/signal.js'
import type { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import type { IndicatorInstanceConfig } from '../../state/indicatorState.js'
import {
  INDICATOR_TEMPLATE_ARCHIVE_VERSION,
  INDICATOR_TEMPLATE_VERSION,
  type IndicatorTemplateApi,
  type IndicatorTemplateApplyResult,
  type IndicatorTemplateArchive,
  type IndicatorTemplateIndicator,
  type IndicatorTemplateSummary,
  type NamedIndicatorTemplate,
  type TemplateWorkspaces,
} from '../types.js'
import {
  INDICATOR_TEMPLATE_ARCHIVE_KEY,
  INDICATOR_TEMPLATE_STORE,
  indicatorTemplateDatabase,
} from './indicatorTemplateDatabase.js'
import {
  decodeTemplateArchive,
  describeUnavailableTemplate,
  isNamedTemplate,
  readTemplateName,
} from './templateArchiveCodec.js'
import { collectTemplateIndicatorIds, selectTemplateIndicators } from './templateExtract.js'
import {
  countWorkspaceInstances,
  findMissingIndicators,
  summarizeIndicators,
  summarizeTemplateIndicators,
} from './templateSummary.js'

/** 最近使用列表的容量上限。 */
const RECENT_LIMIT = 10
const ARCHIVE_CHANGED = 'archive-changed'

const EMPTY_ARCHIVE: IndicatorTemplateArchive = {
  schemaVersion: INDICATOR_TEMPLATE_ARCHIVE_VERSION,
  documents: {},
  recentIds: [],
}

/** 应用和改名需要可识别的文档；不兼容记录留在归档里。 */
function requireTemplate(archive: IndicatorTemplateArchive, id: string): NamedIndicatorTemplate {
  if (!Object.hasOwn(archive.documents, id)) throw new Error('模板不存在')
  const document = archive.documents[id]
  if (!isNamedTemplate(document, id)) throw new Error(describeUnavailableTemplate(document))
  return document
}

/** 模板名在存储前拒绝空白；与界面的校验文案保持一致。 */
function requireName(name: string): string {
  const result = name.trim()
  if (!result) throw new Error('模板名称不能为空')
  return result
}

export class IndicatorTemplateManager implements IndicatorTemplateApi {
  private readonly archiveStore: DocumentStore<IndicatorTemplateArchive> =
    createIndexedDbDocumentStore<IndicatorTemplateArchive>({
      database: indicatorTemplateDatabase,
      storeName: INDICATOR_TEMPLATE_STORE.name,
      key: INDICATOR_TEMPLATE_ARCHIVE_KEY,
      codec: { decode: decodeTemplateArchive, encode: (value) => value },
    })
  private queue: Promise<unknown> = Promise.resolve()
  private readonly listSignal = createSignal<ReadonlyArray<IndicatorTemplateSummary>>([])
  private readonly recentSignal = createSignal<ReadonlyArray<string>>([])
  private channel: BroadcastChannel | undefined
  private disposed = false
  readonly templates = asReadonlySignal(this.listSignal)
  readonly recentTemplateIds = asReadonlySignal(this.recentSignal)
  readonly currentIndicators: ReadonlySignal<ReadonlyArray<IndicatorTemplateIndicator>>

  /**
   * 注册图表读取与写入端口，构造第二层运行时状态。
   *
   * @param dependencies.extractIndicators 从当前图表提取模板需要的指标组合。
   * @param dependencies.applyIndicators 把指标组合恢复到当前图表。
   * @param dependencies.userIndicatorConfigurations 当前各工作区的用户指标，用于摘要与排序。
   * @param dependencies.loadIndicators 恢复前加载指标实现，不改变指标定义。
   */
  constructor(
    private readonly dependencies: {
      extractIndicators(): TemplateWorkspaces
      applyIndicators(workspaces: TemplateWorkspaces): void
      userIndicatorConfigurations: ReadonlySignal<
        Readonly<Record<ChartWorkspaceId, ReadonlyArray<IndicatorInstanceConfig>>>
      >
      loadIndicators?(indicatorIds: ReadonlyArray<string>): Promise<void>
      definitions: import('../../indicators/registry/index.js').DefinitionRegistry
    },
  ) {
    // 摘要与模板列表共享同一份定义投影，只依赖注册表与当前指标状态。
    this.currentIndicators = computed(() =>
      summarizeIndicators(
        dependencies.definitions,
        Object.values(dependencies.userIndicatorConfigurations()).flat(),
      ),
    )
  }

  // ── 归档读写 ──

  /** 订阅同一持久化范围的变更；通知只触发重读，和本地操作共用队列。 */
  private subscribeToChanges(): void {
    if (this.disposed || this.channel || typeof BroadcastChannel === 'undefined') return
    try {
      const database = scopedPersistenceName(indicatorTemplateDatabase.name)
      this.channel = new BroadcastChannel(`${database}:archive-changes`)
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        if (this.disposed || event.data !== ARCHIVE_CHANGED) return
        void this.run(async () => {
          if (!this.disposed) await this.readArchive()
        }).catch((error: unknown) => {
          if (!this.disposed) console.warn('[IndicatorTemplate] 刷新归档失败', error)
        })
      }
    } catch (error) {
      console.warn('[IndicatorTemplate] 无法订阅归档变更', error)
    }
  }

  /** 广播失败时，本次事务仍已提交，调用方可以继续从存储读取。 */
  private notifyChanges(): void {
    try {
      this.channel?.postMessage(ARCHIVE_CHANGED)
    } catch (error) {
      console.warn('[IndicatorTemplate] 无法广播归档变更', error)
    }
  }

  /** 在单个事务内基于最新存储值更新归档，提交后再发布到内存。 */
  private async updateArchive(
    change: (current: IndicatorTemplateArchive) => IndicatorTemplateArchive,
  ): Promise<void> {
    const next = await this.archiveStore.update((current) => change(current ?? EMPTY_ARCHIVE))
    this.notifyChanges()
    this.publish(next)
  }

  /** 只发布摘要与文档写入顺序；重命名同名模板不改变列表位置。 */
  private publish({ documents, recentIds }: IndicatorTemplateArchive): void {
    if (this.disposed) return
    const templates = Object.freeze(
      Object.entries(documents).map(([id, document]) => {
        if (!isNamedTemplate(document, id)) {
          return Object.freeze({
            id,
            name: readTemplateName(document) ?? id,
            labels: Object.freeze([]),
            instanceCount: 0,
            unavailableReason: describeUnavailableTemplate(document),
          })
        }
        return Object.freeze({
          id,
          name: document.name,
          labels: Object.freeze(
            summarizeTemplateIndicators(this.dependencies.definitions, document.workspaces),
          ),
          instanceCount: countWorkspaceInstances(document.workspaces),
        })
      }),
    )
    batch(() => {
      this.listSignal.set(templates)
      this.recentSignal.set(Object.freeze(recentIds.filter((id) => Object.hasOwn(documents, id))))
    })
  }

  /** 串行化归档操作；单次失败不阻断后续操作。 */
  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => {
      this.subscribeToChanges()
      return operation()
    })
    this.queue = result.catch(() => undefined)
    return result
  }

  /** 从存储读取最新归档，并刷新列表和最近使用。 */
  private async readArchive(): Promise<IndicatorTemplateArchive> {
    const archive = (await this.archiveStore.read()) ?? EMPTY_ARCHIVE
    this.publish(archive)
    return archive
  }

  // ── 生命周期 ──

  /** 启动时读取归档；失败不把图表指标列表清空。 */
  initialize(): Promise<void> {
    return this.run(async () => {
      await this.readArchive()
    })
  }

  /** 释放存储资源；模板按显式保存语义，不做退出时的补写。 */
  async dispose(): Promise<void> {
    this.disposed = true
    this.channel?.close()
    this.channel = undefined
    await this.archiveStore.dispose()
  }

  // ── 模板操作 ──

  /** 从存储刷新模板列表，补上未收到的变更。 */
  listTemplates(): Promise<ReadonlyArray<IndicatorTemplateSummary>> {
    return this.run(async () => {
      await this.readArchive()
      return this.templates.peek()
    })
  }

  /** 保存当前指标组合；同名模板按名称覆盖，不产生重复项。 */
  saveTemplate(input: { name: string; indicatorIds?: ReadonlyArray<string> }): Promise<string> {
    return this.run(async () => {
      const name = requireName(input.name)
      const workspaces = selectTemplateIndicators(
        this.dependencies.extractIndicators(),
        input.indicatorIds,
      )
      let id = ''
      await this.updateArchive((current) => {
        const existing = Object.entries(current.documents).find(
          ([, document]) => readTemplateName(document) === name,
        )
        if (existing && !isNamedTemplate(existing[1], existing[0])) {
          throw new Error(`无法覆盖同名模板：${describeUnavailableTemplate(existing[1])}`)
        }
        id = existing ? existing[0] : crypto.randomUUID()
        return {
          ...current,
          documents: {
            ...current.documents,
            [id]: { version: INDICATOR_TEMPLATE_VERSION, workspaces, id, name },
          },
        }
      })
      return id
    })
  }

  /** 修改模板名称；与其他模板重名时拒绝，保持列表名称唯一。 */
  renameTemplate(input: { id: string; name: string }): Promise<void> {
    return this.run(async () => {
      const name = requireName(input.name)
      await this.updateArchive((current) => {
        const target = requireTemplate(current, input.id)
        const conflict = Object.entries(current.documents).some(
          ([id, document]) => id !== input.id && readTemplateName(document) === name,
        )
        if (conflict) throw new Error('已存在同名模板')
        return {
          ...current,
          documents: { ...current.documents, [target.id]: { ...target, name } },
        }
      })
    })
  }

  /** 删除模板，同时从「最近使用」列表中移除。 */
  deleteTemplate(input: { id: string }): Promise<void> {
    return this.run(async () => {
      await this.updateArchive((current) => {
        if (!Object.hasOwn(current.documents, input.id)) throw new Error('模板不存在')
        const documents = { ...current.documents }
        delete documents[input.id]
        return {
          ...current,
          documents,
          recentIds: current.recentIds.filter((id) => id !== input.id),
        }
      })
    })
  }

  /** 应用存储中的最新模板：先加载实现，再替换当前图表上的用户指标。 */
  applyTemplate(input: { id: string }): Promise<IndicatorTemplateApplyResult> {
    return this.run(async () => {
      const archive = await this.readArchive()
      const template = requireTemplate(archive, input.id)
      const indicatorIds = collectTemplateIndicatorIds(template.workspaces)
      // 先加载实现再判断缺失；脚本指标注册完成即可恢复，失败则跳过并报告。
      await this.dependencies.loadIndicators?.(indicatorIds)
      const skipped = findMissingIndicators(this.dependencies.definitions, template.workspaces)
      this.dependencies.applyIndicators(template.workspaces)
      await this.updateArchive((current) => {
        // 加载指标期间其他页面可能已经删除模板。
        if (!Object.hasOwn(current.documents, template.id)) return current
        const recentIds = [template.id, ...current.recentIds.filter((id) => id !== template.id)]
        return { ...current, recentIds: recentIds.slice(0, RECENT_LIMIT) }
      })
      return Object.freeze({
        applied: countWorkspaceInstances(template.workspaces),
        skipped,
      })
    })
  }
}
