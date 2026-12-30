/**
 * 布局归档的持久化解码边界：只接受当前 v2 归档结构。
 *
 * 解码失败返回 null，由文档仓库统一转成损坏错误；编码直接写归档快照。
 */
import type { PersistenceCodec } from '@/foundation/persistence/index.js'
import { isDurableDrawingTool } from '../../drawing/index.js'
import {
  CHART_DOCUMENT_VERSION,
  type LayoutArchive,
  type NamedLayoutDocument,
} from '../types.js'
import { DEFAULT_LAYOUT_ID } from './layoutDefaults.js'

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

/** 当前布局归档的编解码器；迁移与运行时共用同一份结构校验。 */
export const layoutArchiveCodec: PersistenceCodec<LayoutArchive> = {
  decode: decodeArchive,
  encode: (value) => value,
}
