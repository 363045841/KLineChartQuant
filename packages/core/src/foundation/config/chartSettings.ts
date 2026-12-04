/**
 * 图表设置配置
 */

import {
  FOOTPRINT_DEFAULT_PARAMS,
  FOOTPRINT_METRIC_OPTIONS,
  FOOTPRINT_ROW_MODE_OPTIONS,
  FOOTPRINT_ROW_MODES,
  FOOTPRINT_SHAPE,
  FOOTPRINT_TEXT_MODES,
  FOOTPRINT_TEXT_OPTIONS,
} from '../../components/footprint/types.js'
import { MAX_GAP_SLOTS, VISIBLE_GAP_SLOTS } from '../geometry/barSlots.js'
import { AXIS_TYPE_NONE, ScaleType } from '../types/scaleType.js'

export { ScaleType } from '../types/scaleType.js'
export {
  AUTO_PRICE_AXIS_RANGE_MODES,
  availablePriceRangeModes,
  PRICE_AXIS_RANGE_MODE,
  PRICE_AXIS_RATIO_SHARE,
  resolvePriceAxisRangeMode,
} from './priceAxisRangeMode.js'
export type { AutoPriceAxisRangeMode } from './priceAxisRangeMode.js'

export interface SettingItem {
  key: string
  label: string
  type: 'boolean' | 'select' | 'number'
  /** 默认值；可为函数以惰性求值（如 rendererBackend 由能力探测提供）。 */
  default: boolean | string | number | (() => boolean | string | number)
  group?: string
  options?: readonly { readonly value: string; readonly label: string }[]
  min?: number
  max?: number
  step?: number
  /** 所有条件满足时显示该设置；只控制编辑入口。 */
  visibleWhen?: readonly {
    readonly key: string
    readonly values: readonly (string | number | boolean)[]
  }[]
}

export { getDeviceEnvironment, getDeviceType } from '../device/impl/deviceEnvironment.js'
export type { DeviceEnvironment, DeviceType } from '../device/types.js'

/** 渲染后端设置值。 */
type RendererBackendSetting = 'webgpu' | 'webgl' | 'canvas'

/**
 * 把能力探测层级映射为 rendererBackend 设置值。
 * webgl2 归一到 webgl；canvas2d 归一到 canvas；none（SSR / 无 DOM）沿用 webgl 默认。
 *
 * @param tier - detectRendererTier 的探测结果
 * @returns rendererBackend 设置值
 */
export function mapRendererTierToBackend(tier: RendererTier): RendererBackendSetting {
  if (tier === 'webgpu') return 'webgpu'
  if (tier === 'canvas2d') return 'canvas'
  return 'webgl'
}

/** 探测结果的进程级缓存，保证 rendererBackend 默认值只探测一次。 */
let cachedRendererBackendDefault: RendererBackendSetting | null = null

/** rendererBackend 默认值：首次调用做一次能力探测并缓存结果。 */
function defaultRendererBackend(): RendererBackendSetting {
  cachedRendererBackendDefault ??= mapRendererTierToBackend(detectRendererTier().tier)
  return cachedRendererBackendDefault
}

/**
 * 解析 SettingItem 的默认值；为函数时调用取返回值。
 *
 * @param value - SettingItem.default
 * @returns 解析后的默认值
 */
export function resolveSettingDefault(value: SettingItem['default']): boolean | string | number {
  return typeof value === 'function' ? value() : value
}

/** tooltipPosition 取值：none 表示不显示数据悬浮框。 */
export const TOOLTIP_POSITION_NONE = 'none'

/** K 线密度档位：只控制实体间距，不改变实体宽度与影线宽度。 */
export const KLINE_DENSITY = {
  Compact: 'compact',
  Standard: 'standard',
  Loose: 'loose',
} as const

export type KLineDensity = (typeof KLINE_DENSITY)[keyof typeof KLINE_DENSITY]

/** 各密度档位的实体间距系数（间隙 = 实体宽度 × 系数），全仓唯一映射。 */
export const KLINE_GAP_RATIOS: Readonly<Record<KLineDensity, number>> = {
  [KLINE_DENSITY.Compact]: 0.3,
  [KLINE_DENSITY.Standard]: 0.6,
  [KLINE_DENSITY.Loose]: 0.9,
}

/**
 * 把设置里的密度档位解析为几何层使用的间距系数。
 * @param density 密度档位；Partial<ChartSettings> 尚未归一化时缺失，回退标准档
 * @returns 实体间距系数
 */
export function resolveKLineGapRatio(density: KLineDensity | undefined): number {
  return KLINE_GAP_RATIOS[density ?? KLINE_DENSITY.Standard]
}

/** 默认设置配置 */
const FOOTPRINT_VISIBLE_WHEN = [{ key: 'klineShape', values: [FOOTPRINT_SHAPE] }]

/**
 * 「显示空档」开关映射到缺口槽位上限。
 *
 * 关闭时沿用隐藏空档，开启时缺口占两槽；槽位上限是横向投影的输入，
 * 切换后由视口重新投影，不需要重建数据。
 *
 * @param showGapSlots 设置值；未归一化时按关闭处理
 * @returns 单次缺口最多占用的槽位数
 */
export function resolveGapSlotLimit(showGapSlots: boolean | undefined): number {
  return showGapSlots === true ? VISIBLE_GAP_SLOTS : MAX_GAP_SLOTS
}

/** 默认设置配置；工具栏、设置面板与持久化共用。 */
export const DEFAULT_SETTINGS = [
  {
    key: 'klineShape',
    label: 'K 线形态',
    type: 'select',
    default: 'candlestick',
    group: 'toolbar',
    // 哪些形态画成空心主体由 HOLLOW_BODY_KLINE_SHAPES 声明，不在选项里就地表达。
    options: [
      { value: 'candlestick', label: '实心 K 线' },
      { value: 'hollow-candlestick', label: '空心 K 线' },
      { value: 'ohlc-bar', label: '美国线' },
      { value: 'high-low', label: '高 - 低线' },
      { value: 'line', label: '线形图' },
      { value: 'area', label: '面积图' },
      { value: FOOTPRINT_SHAPE, label: '足迹图' },
    ],
  },
  {
    key: 'footprintRowMode',
    label: '分行方式',
    type: 'select',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.rowMode,
    options: FOOTPRINT_ROW_MODE_OPTIONS,
    visibleWhen: FOOTPRINT_VISIBLE_WHEN,
  },
  {
    key: 'footprintRowPeriod',
    label: '振幅周期',
    type: 'number',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.rowPeriod,
    min: 1,
    step: 1,
    visibleWhen: [
      ...FOOTPRINT_VISIBLE_WHEN,
      {
        key: 'footprintRowMode',
        values: [FOOTPRINT_ROW_MODES.AverageRange, FOOTPRINT_ROW_MODES.ATR],
      },
    ],
  },
  {
    key: 'footprintTargetRows',
    label: '目标行数',
    type: 'number',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.targetRows,
    step: 1,
    visibleWhen: [
      ...FOOTPRINT_VISIBLE_WHEN,
      {
        key: 'footprintRowMode',
        values: [FOOTPRINT_ROW_MODES.AverageRange, FOOTPRINT_ROW_MODES.ATR],
      },
    ],
  },
  {
    key: 'footprintTicksPerRow',
    label: '每行跳数',
    type: 'number',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.ticksPerRow,
    min: 1,
    max: 100000,
    step: 1,
    visibleWhen: [
      ...FOOTPRINT_VISIBLE_WHEN,
      { key: 'footprintRowMode', values: [FOOTPRINT_ROW_MODES.Fixed] },
    ],
  },
  {
    key: 'footprintImbalanceRatio',
    label: '不平衡倍数',
    type: 'number',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.imbalanceRatio,
    min: 1,
    max: 100,
    step: 1,
    visibleWhen: FOOTPRINT_VISIBLE_WHEN,
  },
  {
    key: 'footprintMetric',
    label: '数值口径',
    type: 'select',
    group: 'footprint',
    default: FOOTPRINT_DEFAULT_PARAMS.metric,
    options: FOOTPRINT_METRIC_OPTIONS,
    visibleWhen: FOOTPRINT_VISIBLE_WHEN,
  },
  {
    key: 'footprintTextMode',
    label: '文字模式',
    type: 'select',
    group: 'footprint',
    default: FOOTPRINT_TEXT_MODES.BidAsk,
    options: FOOTPRINT_TEXT_OPTIONS,
    visibleWhen: FOOTPRINT_VISIBLE_WHEN,
  },
  {
    key: 'displayTimeZone',
    label: '显示时区',
    type: 'select',
    default: 'UTC',
    group: 'main',
    options: [
      { value: 'UTC', label: 'UTC' },
      { value: 'local', label: '本地' },
    ],
  },
  { key: 'showGridLines', label: '显示网格', type: 'boolean', default: true, group: 'main' },
  {
    key: 'showLastPriceCountdown',
    label: 'K线倒计时',
    type: 'boolean',
    default: true,
    group: 'main',
  },
  {
    key: 'mainRightAxisTypeSetting',
    label: '主图右轴类型',
    type: 'select',
    default: ScaleType.Linear,
    group: 'priceAxis',
    options: [
      { value: AXIS_TYPE_NONE, label: '不显示' },
      { value: ScaleType.Linear, label: '常规轴' },
      { value: ScaleType.Log, label: '对数轴' },
      { value: ScaleType.Percent, label: '百分比轴' },
    ],
  },
  {
    key: 'priceAxisPosition',
    label: '价格轴位置',
    type: 'select',
    default: 'right',
    group: 'priceAxis',
    options: [
      { value: 'left', label: '左侧' },
      { value: 'right', label: '右侧' },
    ],
  },
  {
    key: 'mainLeftAxisDisplaySetting',
    label: '左轴显示',
    type: 'select',
    default: 'none',
    group: 'priceAxis',
    options: [
      { value: 'none', label: '不显示' },
      { value: 'price', label: '价格' },
      { value: 'percent', label: '百分比' },
    ],
  },
  {
    key: 'klineDensity',
    label: 'K 线密度',
    type: 'select',
    default: KLINE_DENSITY.Standard,
    group: 'style',
    options: [
      { value: KLINE_DENSITY.Compact, label: '紧凑' },
      { value: KLINE_DENSITY.Standard, label: '标准' },
      { value: KLINE_DENSITY.Loose, label: '宽松' },
    ],
  },
  {
    // 只在日线以下周期生效；交易日归属由市场会话的 tradingDayStartMinute 决定。
    key: 'showTradingDaySeparator',
    label: '交易日间隔',
    type: 'boolean',
    default: true,
    group: 'style',
  },
  {
    // 只在日线以下周期生效：日线及以上本来就按一槽一根绘制，不产生缺口留白。
    key: 'showGapSlots',
    label: '显示空档',
    type: 'boolean',
    default: false,
    group: 'style',
  },
  {
    key: 'isAsiaMarket',
    label: '亚洲市场颜色（红涨绿跌）',
    type: 'boolean',
    default: false,
    group: 'style',
  },
  {
    key: 'rendererBackend',
    label: '渲染后端',
    type: 'select',
    default: defaultRendererBackend,
    group: 'main',
    options: [
      { value: 'webgl', label: 'WebGL' },
      { value: 'webgpu', label: 'WebGPU' },
      { value: 'canvas', label: 'Canvas' },
    ],
  },
  {
    key: 'theme',
    label: '明暗模式',
    type: 'select',
    default: 'dark',
    group: 'style',
    options: [
      { value: 'light', label: '浅色' },
      { value: 'dark', label: '深色' },
      { value: 'auto', label: '跟随系统' },
    ],
  },
  {
    key: 'enableCanvasProfiler',
    label: 'Canvas 性能分析插桩',
    type: 'boolean',
    default: false,
    group: 'experimental',
  },
  {
    key: 'marketDataCacheMaxMiB',
    label: '行情缓存上限（MiB）',
    type: 'number',
    default: 50,
    min: 5,
    max: 512,
    step: 1,
    group: 'datasource',
  },
  {
    key: 'tooltipPosition',
    label: '数据悬浮框',
    type: 'select',
    default: TOOLTIP_POSITION_NONE,
    group: 'main',
    options: [
      { value: 'adaptive', label: '自适应右上、左上角' },
      { value: 'crosshair', label: '跟随十字线' },
      { value: TOOLTIP_POSITION_NONE, label: '不显示' },
    ],
  },
] as const

type _SettingTuple = typeof DEFAULT_SETTINGS

/** 已声明的设置键；DEFAULT_SETTINGS 是唯一清单。 */
export type SettingKey = _SettingTuple[number]['key']

type _SettingByKey = {
  [Item in _SettingTuple[number] as Item['key']]: Item['type'] extends 'boolean'
    ? boolean
    : Item['type'] extends 'number'
      ? number
      : Item extends { type: 'select'; options: ReadonlyArray<{ value: infer V }> }
        ? V
        : string
}

/**
 * 设置之外的业务元数据。
 *
 * 只允许显式声明的键：它们随内存设置一起保存，但不进入布局文档。
 * 不在这里声明的字段会被归一化丢弃，键名写错在编译期就暴露。
 */
export interface ChartSettingsExtensions {
  /** 分时昨收；由数据层写入，百分比轴与面积基准共用同一口径。 */
  preClose?: number
}

/** 图表设置类型（从 DEFAULT_SETTINGS 自动推导，扩展字段需显式声明） */
export type ChartSettings = {
  [K in keyof _SettingByKey]?: _SettingByKey[K]
} & ChartSettingsExtensions & {
    colorPresetSettings?: ColorPresetSettings
  }

/**
 * 按运行期键读取设置。
 *
 * 键来自配置数据而非字面量，只有这一处需要擦除键的类型；字面量访问仍由编译器检查。
 *
 * @param settings 设置片段
 * @param key DEFAULT_SETTINGS 里声明的键
 * @returns 该键的值；未设置时为 undefined
 */
export function readSetting(settings: Partial<ChartSettings>, key: string): unknown {
  return (settings as Partial<Record<string, unknown>>)[key]
}

/**
 * 按运行期键写入设置。
 *
 * @param settings 可写的设置对象（响应式代理同样适用）
 * @param key DEFAULT_SETTINGS 里声明的键
 * @param value 新值
 */
export function writeSetting(settings: Partial<ChartSettings>, key: string, value: unknown): void {
  ;(settings as Record<string, unknown>)[key] = value
}

/** 设置显示条件只影响编辑入口，隐藏时仍保存用户参数。 */
export function isSettingVisible(item: SettingItem, settings: ChartSettings): boolean {
  return (
    item.visibleWhen === undefined ||
    item.visibleWhen.every((condition) =>
      condition.values.some((value) => readSetting(settings, condition.key) === value),
    )
  )
}

/** K 线形态取值；与 DEFAULT_SETTINGS 的 klineShape 选项共用同一份推论类型。 */
type KLineShapeValue = NonNullable<ChartSettings['klineShape']>

/**
 * 实体画成空心轮廓的 K 线形态。
 *
 * 空心 K 线只画实体边框并保留影线；足迹图同样先以空心轮廓占位，再由足迹 Layer
 * 在轮廓之上叠加成交分布，因此两者共用同一份判定。形态与画法的对应关系只此一处，
 * 渲染器不得自行追加比较；需要第三种空心主体时在这里登记。
 */
export const HOLLOW_BODY_KLINE_SHAPES: ReadonlySet<KLineShapeValue> = new Set<KLineShapeValue>([
  'hollow-candlestick',
  FOOTPRINT_SHAPE,
])

/** 允许随设置一起保存的扩展字段；新增字段必须在 ChartSettingsExtensions 里声明。 */
const EXTENSION_SETTING_KEYS = ['preClose'] as const satisfies ReadonlyArray<
  keyof ChartSettingsExtensions
>

/**
 * 归一化设置：用 DEFAULT_SETTINGS 补齐缺失 key，只保留已声明的扩展字段。
 * 只解析传入设置，不读取存储；设置持久化由布局管理器负责。
 *
 * @param partial - 设置片段
 * @returns 补齐后的完整 ChartSettings
 */
export function normalizeSettings(partial?: Partial<ChartSettings>): ChartSettings {
  const source = partial
  const result: ChartSettings = {}
  DEFAULT_SETTINGS.forEach((item) => {
    // 未在 partial 中指定的 key 回退到 DEFAULT_SETTINGS 的默认值
    // 用 ?? 而非 ||，确保显式传入 false / '' 不会被默认值覆盖
    writeSetting(
      result,
      item.key,
      readSetting(source ?? {}, item.key) ?? resolveSettingDefault(item.default),
    )
  })
  result.colorPresetSettings = normalizeColorPresetSettings(source?.colorPresetSettings)
  // 扩展字段只复制声明过的键，未声明的业务元数据一律丢弃。
  for (const key of EXTENSION_SETTING_KEYS) {
    const value = source?.[key]
    if (value !== undefined) result[key] = value
  }
  return result
}

import {
  type ColorPresetSettings,
  normalizeColorPresetSettings,
} from '../tokens/colorPresetSettings.js'
import { detectRendererTier, type RendererTier } from '../utils/rendererCapability.js'

export type {
  AxisDisplaySetting,
  PriceScaleTypeSetting,
  RightAxisTypeSetting,
} from './axisSettings.js'
export {
  resolveAxisDisplaySetting,
  resolveEffectiveAxisDisplay,
  resolvePriceScaleTypeSetting,
  resolveRightAxisDisplayFromType,
  resolveRightAxisTypeSetting,
} from './axisSettings.js'
