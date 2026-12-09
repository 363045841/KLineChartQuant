/**
 * 布局归档的存储边界迁移：v8 / v1 旧格式一次性翻译成当前 v2。
 *
 * 旧记录只在这个文件里出现；运行时、状态与文档解码只认识 v2。
 * 迁移把结果写到当前库，旧库记录原样保留，可随时回看。
 */

import type { TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
import { type ChartSettings, normalizeSettings } from '../../../foundation/config/chartSettings.js'
import {
  isPriceAxisRangeMode,
  PRICE_AXIS_RANGE_MODE,
  type PriceAxisRangeMode,
} from '../../../foundation/config/priceAxisRangeMode.js'
import type { DocumentKey, DocumentStore } from '../../../foundation/persistence/types.js'
import type { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import { ScaleType } from '../../../foundation/types/scaleType.js'
import {
  DEFAULT_DRAWING_TOOLBAR,
  DRAWING_TOOLBAR_CATALOG,
  type DrawingObject,
  type DrawingToolbarGroupId,
  type DrawingToolId,
  isDurableDrawingTool,
} from '../../drawing/index.js'
import {
  AXIS_GROUP_DRAWING,
  axisGroupId,
  createAxisConfig,
  indicatorAxisGroupKey,
  parseAxisId,
  priceAxisId,
} from '../../pane/axisGroups.js'
import type { AxisConfig, AxisConfigMap } from '../../pane/axisTypes.js'
import { MAIN_PANE_ID } from '../../pane/types.js'
import { CANDLE_RENDERER_NAME } from '../../renderers/rendererIds.js'
import type { PriceRange } from '../../scale/index.js'
import type { IndicatorInstanceConfig } from '../../state/indicatorState.js'
import type { SystemObjectSnapshot } from '../../state/systemObjectState.js'
import type { SeriesViewportSnapshot } from '../../viewport/viewMemory/types.js'
import {
  CHART_DOCUMENT_VERSION,
  type LayoutArchive,
  type LayoutPaneConfig,
  type LayoutSymbolSelection,
  type LayoutWorkspace,
  type LayoutWorkspaces,
  type NamedLayoutDocument,
} from '../types.js'
import {
  LEGACY_CHART_DOCUMENT_DATABASE_NAME,
  LEGACY_LAYOUT_DATABASE_NAME,
} from './layoutDatabase.js'
import {
  createDefaultLayoutWorkspace,
  DEFAULT_LAYOUT_ID,
  DEFAULT_LAYOUT_NAME,
} from './layoutDefaults.js'
import { selectLayoutSettings } from './layoutSettings.js'

const STORE_NAME = 'layouts'
/** v8 的价格序列轴身份；价格轴在新库里按 Pane + 量纲组重新生成。 */
const LEGACY_PRICE_AXIS_ID = 'object:plugin:candle'
const LEGACY_PRICE_OBJECT_ID = 'candle'
const TOOLBAR_GROUP_IDS: ReadonlySet<string> = new Set(
  DRAWING_TOOLBAR_CATALOG.map((group) => group.id),
)

/** 普通对象判定；旧归档只在存储边界做浅层结构校验。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is ReadonlyArray<string> {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isScaleType(value: unknown): value is ScaleType {
  return value === ScaleType.Linear || value === ScaleType.Log || value === ScaleType.Percent
}

function isAxisSide(value: unknown): value is 'left' | 'right' {
  return value === 'left' || value === 'right'
}

function isFiniteNonZero(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value !== 0
}

function isPriceRange(value: unknown): value is PriceRange {
  return (
    isRecord(value) &&
    typeof value.minPrice === 'number' &&
    typeof value.maxPrice === 'number' &&
    Number.isFinite(value.minPrice) &&
    Number.isFinite(value.maxPrice) &&
    value.minPrice <= value.maxPrice
  )
}

function isDrawingArray(value: unknown): value is ReadonlyArray<DrawingObject> {
  return Array.isArray(value)
}

function isSettings(value: unknown): value is Partial<ChartSettings> {
  return isRecord(value)
}

function isToolbarGroup(value: string): value is DrawingToolbarGroupId {
  return TOOLBAR_GROUP_IDS.has(value)
}

/** 周期可见性只在结构完整时保留，未知形状视为未声明。 */
function readTimeframeVisibility(value: unknown): TimeframeVisibility | undefined {
  if (!isRecord(value)) return undefined
  if (value.mode === 'all') return { mode: 'all' }
  if (
    (value.mode === 'above' || value.mode === 'below' || value.mode === 'current') &&
    typeof value.period === 'string'
  )
    return { mode: value.mode, period: value.period }
  return undefined
}

/** 指标实例按字段重建，旧文档缺字段的条目直接跳过。 */
function readInstances(value: unknown): ReadonlyArray<IndicatorInstanceConfig> {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    const { instanceId, indicatorId, paneId, ordinal, hidden, params } = item
    if (
      typeof instanceId !== 'string' ||
      typeof indicatorId !== 'string' ||
      typeof paneId !== 'string' ||
      typeof ordinal !== 'number' ||
      !isRecord(params)
    )
      return []
    const timeframeVisibility = readTimeframeVisibility(item.timeframeVisibility)
    return [
      {
        instanceId,
        indicatorId,
        paneId,
        ordinal,
        ...(hidden === true ? { hidden: true as const } : {}),
        ...(timeframeVisibility === undefined ? {} : { timeframeVisibility }),
        params,
      },
    ]
  })
}

function readPaneSpecs(value: unknown): ReadonlyArray<LayoutPaneConfig> {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    const { id, ratio, visible, minHeightPx } = item
    if (typeof id !== 'string' || typeof ratio !== 'number' || !Number.isFinite(ratio)) return []
    return [
      {
        id,
        ratio,
        ...(typeof visible === 'boolean' ? { visible } : {}),
        ...(typeof minHeightPx === 'number' && Number.isFinite(minHeightPx) ? { minHeightPx } : {}),
      },
    ]
  })
}

function readSystemObjects(value: unknown): SystemObjectSnapshot | undefined {
  if (!isRecord(value)) return undefined
  const z: Record<string, number> = {}
  if (isRecord(value.z))
    for (const [id, entry] of Object.entries(value.z))
      if (typeof entry === 'number' && Number.isFinite(entry)) z[id] = entry
  const paneId: Record<string, string> = {}
  if (isRecord(value.paneId))
    for (const [id, entry] of Object.entries(value.paneId))
      if (typeof entry === 'string') paneId[id] = entry
  return {
    hidden: isStringArray(value.hidden) ? [...value.hidden] : [],
    z,
    paneId,
  }
}

function readViewport(
  value: unknown,
): Readonly<Record<string, SeriesViewportSnapshot>> | undefined {
  if (!isRecord(value)) return undefined
  const viewport: Record<string, SeriesViewportSnapshot> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue
    if (typeof entry.fromTime !== 'number' || typeof entry.toTime !== 'number') continue
    if (!Number.isFinite(entry.fromTime) || !Number.isFinite(entry.toTime)) continue
    viewport[key] = { fromTime: entry.fromTime, toTime: entry.toTime }
  }
  return viewport
}

function readCurrentSymbol(value: unknown): LayoutSymbolSelection | null | undefined {
  if (value === null) return null
  if (!isRecord(value)) return undefined
  const { source, instrumentId, symbol } = value
  if (typeof source !== 'string' || typeof instrumentId !== 'string' || typeof symbol !== 'string')
    return undefined
  return {
    ...(typeof value.period === 'string' ? { period: value.period } : {}),
    ...(typeof value.adjust === 'string' ? { adjust: value.adjust } : {}),
    ...(typeof value.startDate === 'string' ? { startDate: value.startDate } : {}),
    ...(typeof value.endDate === 'string' ? { endDate: value.endDate } : {}),
    ...(typeof value.incremental === 'boolean' ? { incremental: value.incremental } : {}),
    source,
    instrumentId,
    symbol,
  }
}

/** 工具栏快照按当前契约重建；旧文档没有该字段时使用默认值。 */
function readInteraction(value: unknown) {
  if (!isRecord(value)) return DEFAULT_DRAWING_TOOLBAR
  const tool =
    typeof value.tool === 'string' && isDurableDrawingTool(value.tool)
      ? value.tool
      : DEFAULT_DRAWING_TOOLBAR.tool
  const groupMemory: Partial<Record<DrawingToolbarGroupId, DrawingToolId>> = {}
  if (isRecord(value.groupMemory)) {
    for (const [group, savedTool] of Object.entries(value.groupMemory)) {
      if (isToolbarGroup(group) && typeof savedTool === 'string' && isDurableDrawingTool(savedTool))
        groupMemory[group] = savedTool
    }
  }
  const magnetMode =
    value.magnetMode === 'off' || value.magnetMode === 'weak' || value.magnetMode === 'strong'
      ? value.magnetMode
      : DEFAULT_DRAWING_TOOLBAR.magnetMode
  const resumeMagnetMode: 'weak' | 'strong' | undefined =
    value.resumeMagnetMode === 'weak' || value.resumeMagnetMode === 'strong'
      ? value.resumeMagnetMode
      : undefined
  return {
    tool,
    groupMemory,
    magnetMode,
    ...(resumeMagnetMode === undefined ? {} : { resumeMagnetMode }),
    continuousDrawing:
      typeof value.continuousDrawing === 'boolean'
        ? value.continuousDrawing
        : DEFAULT_DRAWING_TOOLBAR.continuousDrawing,
    globalDrawingLock:
      typeof value.globalDrawingLock === 'boolean'
        ? value.globalDrawingLock
        : DEFAULT_DRAWING_TOOLBAR.globalDrawingLock,
  }
}

/** 旧 v8 轴身份：价格序列单独映射，其余 `axis:` 身份已经与新格式一致。 */
function legacyAxisId(
  oldKey: string,
  pricePaneId: string,
  paneIds: ReadonlySet<string>,
  instances: ReadonlyArray<IndicatorInstanceConfig>,
): string | null {
  if (oldKey === LEGACY_PRICE_AXIS_ID) return priceAxisId(pricePaneId)
  if (oldKey.startsWith('axis:')) return oldKey
  if (!oldKey.startsWith('object:')) {
    // 更早的版本按 Pane 保存刻度偏好；映射到该 Pane 的主内容轴。
    if (!paneIds.has(oldKey)) return null
    if (oldKey === pricePaneId) return priceAxisId(pricePaneId)
    const instance = instances.find((item) => item.paneId === oldKey)
    return instance
      ? axisGroupId(oldKey, indicatorAxisGroupKey(instance.indicatorId))
      : axisGroupId(oldKey, AXIS_GROUP_DRAWING)
  }
  const objectId = oldKey.slice('object:'.length)
  const instance = instances.find((item) => item.instanceId === objectId)
  if (!instance) return null
  return instance.paneId === pricePaneId
    ? priceAxisId(pricePaneId)
    : axisGroupId(instance.paneId, indicatorAxisGroupKey(instance.indicatorId))
}

/** 旧主图价格轴的默认刻度：分时用创建默认，K 线优先右轴设置，再看左轴显示。 */
function defaultPriceScale(
  workspaceId: ChartWorkspaceId,
  base: AxisConfig,
  settings: Record<string, unknown>,
): ScaleType {
  if (workspaceId === 'timeshare') return base.scale.type
  const right = settings.mainRightAxisTypeSetting
  if (right === ScaleType.Linear || right === ScaleType.Log || right === ScaleType.Percent)
    return right
  const left = settings.mainLeftAxisDisplaySetting
  return right === 'none' && left === 'percent' ? ScaleType.Percent : ScaleType.Linear
}

/** 旧主图价格轴显示侧：右轴被隐藏且左轴可见时落在左侧。 */
function priceAxisSide(
  workspaceId: ChartWorkspaceId,
  base: AxisConfig,
  settings: Record<string, unknown>,
): 'left' | 'right' {
  if (workspaceId === 'timeshare') return base.side
  const right = settings.mainRightAxisTypeSetting
  const left = settings.mainLeftAxisDisplaySetting
  if (right === 'none' && (left === 'percent' || left === 'price')) return 'left'
  return isAxisSide(settings.priceAxisPosition) ? settings.priceAxisPosition : base.side
}

/**
 * 由旧字段生成一条完整 v2 配置。
 *
 * v1 / v8 只负责把旧字段喂进来；缺省值仍由 createAxisConfig 决定。
 */
function buildAxisConfig(options: {
  workspaceId: ChartWorkspaceId
  groupKey: string
  scaleType?: unknown
  baseValue?: unknown
  rangeMode?: unknown
  range?: unknown
  side?: unknown
}): AxisConfig {
  const base = createAxisConfig(options.workspaceId, options.groupKey)
  const scaleType = isScaleType(options.scaleType) ? options.scaleType : base.scale.type
  const scale: AxisConfig['scale'] =
    scaleType === ScaleType.Percent
      ? {
          type: ScaleType.Percent,
          base: isFiniteNonZero(options.baseValue)
            ? { mode: 'manual', value: options.baseValue }
            : { mode: 'auto' },
        }
      : base.scale.type === scaleType
        ? base.scale
        : { type: scaleType }
  const mode = options.rangeMode
  const range: AxisConfig['range'] = isPriceAxisRangeMode(mode)
    ? mode === PRICE_AXIS_RANGE_MODE.Manual
      ? {
          mode: PRICE_AXIS_RANGE_MODE.Manual,
          range: isPriceRange(options.range)
            ? { minPrice: options.range.minPrice, maxPrice: options.range.maxPrice }
            : null,
        }
      : { mode }
    : base.range
  const side = isAxisSide(options.side) ? options.side : base.side
  return Object.freeze({ side, scale: Object.freeze(scale), range: Object.freeze(range) })
}

/** 按旧轴键生成一条完整 v2 配置；未知字段保持创建默认。 */
function buildV8Axis(options: {
  workspaceId: ChartWorkspaceId
  oldKey: string
  axisId: string
  priceAxis: string
  paneScaleTypes: Record<string, unknown>
  modes: Record<string, unknown>
  ranges: Record<string, unknown>
  bases: Record<string, unknown>
  settings: Record<string, unknown>
}): AxisConfig | null {
  const parsed = parseAxisId(options.axisId)
  if (!parsed) return null
  const base = createAxisConfig(options.workspaceId, parsed.groupKey)
  const pricePaneId = parseAxisId(options.priceAxis)?.paneId
  const isPriceAxis = options.axisId === options.priceAxis
  const storedScale =
    options.paneScaleTypes[options.oldKey] ??
    (isPriceAxis && pricePaneId !== undefined ? options.paneScaleTypes[pricePaneId] : undefined)
  const scaleType = isScaleType(storedScale)
    ? storedScale
    : isPriceAxis
      ? defaultPriceScale(options.workspaceId, base, options.settings)
      : undefined
  const mode =
    options.modes[options.oldKey] ??
    (isPriceAxis && pricePaneId !== undefined ? options.modes[pricePaneId] : undefined)
  const storedRange =
    options.ranges[options.oldKey] ??
    (isPriceAxis && pricePaneId !== undefined ? options.ranges[pricePaneId] : undefined)
  return buildAxisConfig({
    workspaceId: options.workspaceId,
    groupKey: parsed.groupKey,
    scaleType,
    baseValue: options.bases[options.oldKey],
    rangeMode: mode,
    range: storedRange,
    side: isPriceAxis ? priceAxisSide(options.workspaceId, base, options.settings) : undefined,
  })
}

function convertV1Workspace(workspaceId: ChartWorkspaceId, value: unknown): LayoutWorkspace | null {
  if (!isRecord(value) || !Array.isArray(value.instances) || !Array.isArray(value.paneSpecs))
    return null
  const overrides = isRecord(value.axes) ? value.axes : {}
  const axes: Record<string, AxisConfig> = {}
  for (const [axisId, override] of Object.entries(overrides)) {
    const parsed = parseAxisId(axisId)
    if (!parsed || !isRecord(override)) continue
    axes[axisId] = buildAxisConfig({
      workspaceId,
      groupKey: parsed.groupKey,
      scaleType: override.scaleType,
      baseValue: override.baseValue,
      rangeMode: override.rangeMode,
      range: override.range,
      side: override.side,
    })
  }
  return {
    instances: readInstances(value.instances),
    paneSpecs: readPaneSpecs(value.paneSpecs),
    axes: Object.freeze(axes),
  }
}

function convertV8Workspace(
  workspaceId: ChartWorkspaceId,
  value: unknown,
  pricePaneId: string,
  modes: Record<string, unknown>,
  ranges: Record<string, unknown>,
  bases: Record<string, unknown>,
  settings: Record<string, unknown>,
): LayoutWorkspace | null {
  if (!isRecord(value) || !Array.isArray(value.instances) || !Array.isArray(value.paneSpecs))
    return null
  const instances = readInstances(value.instances)
  const paneSpecs = readPaneSpecs(value.paneSpecs)
  const paneScaleTypes = isRecord(value.paneScaleTypes) ? value.paneScaleTypes : {}
  const paneIds = new Set(paneSpecs.map((pane) => pane.id))
  paneIds.add(pricePaneId)
  const priceAxis = priceAxisId(pricePaneId)
  const axes: Record<string, AxisConfig> = {}
  const add = (oldKey: string, axisId: string): void => {
    if (axes[axisId] !== undefined) return
    const parsed = parseAxisId(axisId)
    if (!parsed || !paneIds.has(parsed.paneId)) return
    const config = buildV8Axis({
      workspaceId,
      oldKey,
      axisId,
      priceAxis,
      paneScaleTypes,
      modes,
      ranges,
      bases,
      settings,
    })
    if (config) axes[axisId] = config
  }
  add(LEGACY_PRICE_AXIS_ID, priceAxis)
  const keys = new Set([
    ...Object.keys(paneScaleTypes),
    ...Object.keys(modes),
    ...Object.keys(ranges),
    ...Object.keys(bases),
  ])
  for (const oldKey of keys) {
    const axisId = legacyAxisId(oldKey, pricePaneId, paneIds, instances)
    if (axisId) add(oldKey, axisId)
  }
  return {
    instances,
    paneSpecs,
    axes: Object.freeze(axes),
  }
}

/** 旧文档的公共字段；版本专属的 workspaces 由调用方生成。 */
function finalizeDocument(options: {
  raw: Record<string, unknown>
  id: string
  name: string
  workspaces: LayoutWorkspaces
}): NamedLayoutDocument {
  const settings = selectLayoutSettings(
    isSettings(options.raw.settings) ? options.raw.settings : {},
  )
  const currentSymbol = readCurrentSymbol(options.raw.currentSymbol)
  const viewport = readViewport(options.raw.viewport)
  const systemObjects = readSystemObjects(options.raw.systemObjects)
  return {
    version: CHART_DOCUMENT_VERSION,
    id: options.id,
    name: options.name,
    ...(currentSymbol === undefined ? {} : { currentSymbol }),
    ...(options.raw.unreadableSymbol === undefined
      ? {}
      : { unreadableSymbol: options.raw.unreadableSymbol }),
    workspaces: options.workspaces,
    settings,
    drawings: isDrawingArray(options.raw.drawings) ? [...options.raw.drawings] : [],
    ...(systemObjects === undefined ? {} : { systemObjects }),
    favoriteIndicatorIds: isStringArray(options.raw.favoriteIndicatorIds)
      ? [...options.raw.favoriteIndicatorIds]
      : [],
    ...(viewport === undefined ? {} : { viewport }),
    interaction: readInteraction(options.raw.interaction),
  }
}

function convertV1Document(
  raw: Record<string, unknown>,
  id: string,
  name: string,
): NamedLayoutDocument | null {
  if (raw.version !== 1 || !isRecord(raw.workspaces)) return null
  const kline = convertV1Workspace('kline', raw.workspaces.kline)
  const timeshare = convertV1Workspace('timeshare', raw.workspaces.timeshare)
  if (!kline || !timeshare) return null
  return finalizeDocument({ raw, id, name, workspaces: { kline, timeshare } })
}

function convertV8Document(
  raw: Record<string, unknown>,
  id: string,
  name: string,
): NamedLayoutDocument | null {
  if (raw.version !== 8 || !isRecord(raw.workspaces)) return null
  const settings = isRecord(raw.settings) ? raw.settings : {}
  const systemObjects = readSystemObjects(raw.systemObjects)
  const pricePaneId =
    systemObjects?.paneId[LEGACY_PRICE_OBJECT_ID] ??
    systemObjects?.paneId['plugin:candle'] ??
    MAIN_PANE_ID
  const modes = isRecord(raw.panePriceAxisModes) ? raw.panePriceAxisModes : {}
  const ranges = isRecord(raw.panePriceAxisRanges) ? raw.panePriceAxisRanges : {}
  const bases = isRecord(raw.axisBaseValues) ? raw.axisBaseValues : {}
  const kline = convertV8Workspace(
    'kline',
    raw.workspaces.kline,
    pricePaneId,
    modes,
    ranges,
    bases,
    settings,
  )
  const timeshare = convertV8Workspace(
    'timeshare',
    raw.workspaces.timeshare,
    pricePaneId,
    modes,
    ranges,
    bases,
    settings,
  )
  if (!kline || !timeshare) return null
  return finalizeDocument({ raw, id, name, workspaces: { kline, timeshare } })
}

/** 读取旧归档里能转换的文档；未知版本跳过，不阻断其他布局。 */
function convertLegacyArchive(value: unknown): LayoutArchive | null {
  if (!isRecord(value) || !isRecord(value.documents)) return null
  if (typeof value.activeId !== 'string' || typeof value.autoSave !== 'boolean') return null
  const documents: Record<string, NamedLayoutDocument> = {}
  for (const [id, rawDocument] of Object.entries(value.documents)) {
    if (!isRecord(rawDocument)) continue
    if (typeof rawDocument.id !== 'string' || rawDocument.id !== id) continue
    if (typeof rawDocument.name !== 'string') continue
    const converted =
      rawDocument.version === 1
        ? convertV1Document(rawDocument, id, rawDocument.name)
        : rawDocument.version === 8
          ? convertV8Document(rawDocument, id, rawDocument.name)
          : null
    if (converted) documents[id] = converted
  }
  if (Object.keys(documents).length === 0) return null
  return { documents, activeId: value.activeId, autoSave: value.autoSave }
}

/** 一个 v2 默认布局；旧归档缺少 default 时用它补位。 */
function createDefaultDocument(): NamedLayoutDocument {
  return {
    version: CHART_DOCUMENT_VERSION,
    id: DEFAULT_LAYOUT_ID,
    name: DEFAULT_LAYOUT_NAME,
    currentSymbol: null,
    workspaces: {
      kline: createDefaultLayoutWorkspace('kline'),
      timeshare: createDefaultLayoutWorkspace('timeshare'),
    },
    settings: selectLayoutSettings(normalizeSettings()),
    drawings: [],
    favoriteIndicatorIds: [],
    interaction: DEFAULT_DRAWING_TOOLBAR,
  }
}

/** v1 优先；v1 没有的布局由 v8 补入，旧记录不删除。 */
function mergeArchives(v1: LayoutArchive | null, v8: LayoutArchive | null): LayoutArchive {
  // v1 是较新的中间格式，先占住同名身份；v8 同 id 的布局改名为 legacy-* 保留。
  const documents: Record<string, NamedLayoutDocument> = {
    ...(v1?.documents ?? {}),
  }
  for (const [id, document] of Object.entries(v8?.documents ?? {})) {
    if (documents[id] === undefined) {
      documents[id] = document
      continue
    }
    let legacyId = `legacy-${id}`
    let suffix = 2
    while (documents[legacyId] !== undefined) {
      legacyId = `legacy-${id}-${suffix}`
      suffix += 1
    }
    documents[legacyId] = { ...document, id: legacyId, name: `${document.name}（旧版）` }
  }
  if (documents[DEFAULT_LAYOUT_ID] === undefined)
    documents[DEFAULT_LAYOUT_ID] = createDefaultDocument()
  const activeId =
    [v1?.activeId, v8?.activeId, DEFAULT_LAYOUT_ID].find(
      (id): id is string => id !== undefined && documents[id] !== undefined,
    ) ?? DEFAULT_LAYOUT_ID
  return {
    documents,
    activeId,
    autoSave: v1?.autoSave ?? v8?.autoSave ?? true,
  }
}

function toIdbKey(key: DocumentKey): IDBValidKey {
  if (typeof key === 'string' || typeof key === 'number') return key
  return [...key]
}

/** 只打开已存在的库；缺失时不创建空库。 */
async function openExistingDatabase(name: string): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null
  const databases = indexedDB.databases
  if (typeof databases === 'function') {
    const list = await databases.call(indexedDB)
    if (!list.some((database) => database.name === name)) return null
  }
  return await new Promise((resolve) => {
    const request = indexedDB.open(name)
    // 库不存在时会触发 upgrade；中止，避免迁移顺手创建空旧库。
    request.onupgradeneeded = () => request.transaction?.abort()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
}

/** 读取旧库 layouts store 的原始记录；库或 store 不存在时返回 undefined。 */
async function readLegacyRecord(name: string, key: DocumentKey): Promise<unknown> {
  const database = await openExistingDatabase(name)
  if (!database) return undefined
  try {
    if (!database.objectStoreNames.contains(STORE_NAME)) return undefined
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly')
      const request = transaction.objectStore(STORE_NAME).get(toIdbKey(key))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    database.close()
  }
}

/**
 * 一次性迁移旧布局。
 *
 * @param options 目标 v2 仓库、作用域键与错误报告
 */
export async function migrateLegacyLayoutArchive(options: {
  readonly target: DocumentStore<LayoutArchive>
  readonly storageId?: string
  readonly report: (error: unknown) => void
}): Promise<void> {
  const existing = await options.target.read()
  if (existing) return
  const key: DocumentKey =
    options.storageId === undefined ? 'documents' : ['documents', options.storageId]
  const readArchive = async (name: string): Promise<LayoutArchive | null> => {
    try {
      const raw = await readLegacyRecord(name, key)
      if (raw === undefined) return null
      const converted = convertLegacyArchive(raw)
      // 记录存在但一条文档都转换不出来时，明确报告，避免静默从默认布局开始。
      if (converted === null) options.report(new Error(`旧布局无法迁移：${name}`))
      return converted
    } catch (error) {
      options.report(error)
      return null
    }
  }
  const v1 = await readArchive(LEGACY_CHART_DOCUMENT_DATABASE_NAME)
  const v8 = await readArchive(LEGACY_LAYOUT_DATABASE_NAME)
  if (!v1 && !v8) return
  await options.target.write(mergeArchives(v1, v8))
}
