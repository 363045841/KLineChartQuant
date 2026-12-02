/** 指标模板归档的迁移与读取校验，保留无法识别的原始文档。 */
import { ChartWorkspaceId } from '@/foundation/types/chartView.js'
import {
  INDICATOR_TEMPLATE_ARCHIVE_VERSION,
  INDICATOR_TEMPLATE_VERSION,
  type IndicatorTemplateArchive,
  type NamedIndicatorTemplate,
} from '../types.js'

/** 只接受普通记录；数组与其他 IndexedDB 值不能作为归档元数据。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]'
}

/** 校验归档外层；每条模板文档在使用时单独识别。 */
function isArchivePayload(
  value: unknown,
): value is Omit<IndicatorTemplateArchive, 'schemaVersion'> & Record<string, unknown> {
  return (
    isRecord(value) &&
    isRecord(value.documents) &&
    Array.isArray(value.recentIds) &&
    value.recentIds.every((id: unknown) => typeof id === 'string')
  )
}

/** 给已发布的无版本归档标记 schema 2，原样保留文档和最近使用顺序。 */
export function migrateTemplateArchiveToV2(value: unknown): unknown {
  if (!isArchivePayload(value) || Object.hasOwn(value, 'schemaVersion')) return value
  return { ...value, schemaVersion: 2 }
}

/** 无法识别归档时交给 DocumentStore 拒绝读写，避免覆盖已有记录。 */
export function decodeTemplateArchive(value: unknown): IndicatorTemplateArchive | null {
  if (!isArchivePayload(value) || value.schemaVersion !== INDICATOR_TEMPLATE_ARCHIVE_VERSION) {
    return null
  }
  return { ...value, schemaVersion: INDICATOR_TEMPLATE_ARCHIVE_VERSION }
}

/** 校验工作区中列表与恢复入口直接消费的结构。 */
function isTemplateWorkspace(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.instances) &&
    value.instances.every(
      (instance: unknown) =>
        isRecord(instance) &&
        typeof instance.instanceId === 'string' &&
        typeof instance.indicatorId === 'string' &&
        typeof instance.paneId === 'string' &&
        typeof instance.ordinal === 'number' &&
        isRecord(instance.params),
    ) &&
    Array.isArray(value.paneSpecs) &&
    value.paneSpecs.every(
      (pane: unknown) =>
        isRecord(pane) && typeof pane.id === 'string' && typeof pane.ratio === 'number',
    )
  )
}

/** 判断一条原始文档能否交给当前运行时；归档中的记录不会因此被改写。 */
export function isNamedTemplate(value: unknown, id: string): value is NamedIndicatorTemplate {
  if (!isRecord(value)) return false
  const { workspaces } = value
  return (
    value.version === INDICATOR_TEMPLATE_VERSION &&
    value.id === id &&
    typeof value.name === 'string' &&
    isRecord(workspaces) &&
    Object.values(ChartWorkspaceId).every((key) => Object.hasOwn(workspaces, key)) &&
    Object.values(workspaces).every(isTemplateWorkspace)
  )
}

/** 提取已知名称，供列表显示和同名冲突检查。 */
export function readTemplateName(value: unknown): string | undefined {
  return isRecord(value) && typeof value.name === 'string' ? value.name : undefined
}

/** 为当前运行时无法使用的原始文档给出原因。 */
export function describeUnavailableTemplate(value: unknown): string {
  if (
    isRecord(value) &&
    typeof value.version === 'number' &&
    value.version !== INDICATOR_TEMPLATE_VERSION
  ) {
    return `模板版本 ${value.version} 不兼容`
  }
  return '模板格式无法识别'
}
