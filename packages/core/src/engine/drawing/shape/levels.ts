/**
 * 可编辑档位的共享模型：江恩与斐波那契工具共用同一份 level 数据与解析规则。
 *
 * 档位身份是数组索引；比例只参与几何，不再是标签的主键。带绘制文字的工具
 * （江恩）使用 `LabeledDrawingLevel`，Fib 只消费几何档位。
 *
 * `parse` 只接受当前形状；旧文档的 `levels: number[]` 由 `migrate` 在导入边界
 * 一次性迁移。几何与标签层不再兼容历史形状。
 */

import type {
  LevelListEditor,
  LevelListLayout,
  LevelListSettingField,
} from '@/foundation/settings/index.js'
import { DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
import { invalidDrawingParams } from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import type { TypedParamsCodec } from './types.js'

/** 一个几何档位：比例、颜色与启用状态。 */
export type DrawingLevel = {
  readonly ratio: number
  readonly color: string
  readonly enabled: boolean
}

/** 带绘制文字的档位：`label` 是该档位线旁的唯一读数（江恩使用）。 */
export type LabeledDrawingLevel = DrawingLevel & {
  readonly label: string
}

/** 档位参数形状；带文字的档位由具体工具收窄。 */
export type LevelListParams<TLevel extends DrawingLevel = DrawingLevel> = {
  levels: TLevel[]
}

/** 构造档位 codec 的选项。 */
export interface LevelListOptions<TLevel extends DrawingLevel> {
  /** 用于错误信息的 kind。 */
  readonly kind: string
  readonly defaults: readonly TLevel[]
  /** 单个档位的严格解析器；形状自己决定是否要求 label。 */
  readonly parseLevel: (kind: string, value: unknown, index: number) => TLevel
  /** 只有真实存在过 `number[]` 档位的种类才开启；开启后 `migrate` 才接受旧形状。 */
  readonly legacyNumbers?: boolean
  /** 旧 `number[]` 迁移时按比例取色；未命中时回落到调色板。 */
  readonly colorForRatio?: (ratio: number) => string | undefined
  /** 是否在编辑器里提供标签输入。 */
  readonly labelEditable?: boolean
  readonly layout?: LevelListLayout
}

/** 构造一个几何档位。 */
export function level(
  ratio: number,
  color: string,
  enabled = true,
): DrawingLevel {
  return { ratio, color, enabled }
}

/** 构造一个带绘制文字的档位（江恩）。 */
export function labeledLevel(
  ratio: number,
  color: string,
  label: string,
  enabled = true,
): LabeledDrawingLevel {
  return { ratio, color, enabled, label }
}

/** 深拷贝档位表。 */
function cloneLevels<TLevel extends DrawingLevel>(levels: readonly TLevel[]): TLevel[] {
  return levels.map((entry) => ({ ...entry }))
}

/** 是否为有限数字；旧档位迁移用。 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 读取 levels 数组；缺省返回 null，形状不符直接报错。 */
function readLevelsArray(
  raw: Readonly<Record<string, unknown>>,
  kind: string,
): ReadonlyArray<unknown> | null {
  const value = raw.levels
  if (value === undefined) return null
  if (!Array.isArray(value)) invalidDrawingParams(kind, 'Levels must be an array.')
  return value
}

/** 严格校验几何档位：缺字段直接报错，不在解析阶段补默认值。 */
export function parseDrawingLevel(kind: string, value: unknown, index: number): DrawingLevel {
  if (typeof value !== 'object' || value === null) {
    invalidDrawingParams(kind, `Level ${index} must be an object.`)
  }
  const entry = value as Record<string, unknown>
  if (typeof entry.ratio !== 'number' || !Number.isFinite(entry.ratio)) {
    invalidDrawingParams(kind, `Level ${index} ratio must be a finite number.`)
  }
  if (typeof entry.color !== 'string' || entry.color.length === 0) {
    invalidDrawingParams(kind, `Level ${index} color must be a non-empty string.`)
  }
  if (typeof entry.enabled !== 'boolean') {
    invalidDrawingParams(kind, `Level ${index} enabled must be a boolean.`)
  }
  return { ratio: entry.ratio, color: entry.color, enabled: entry.enabled }
}

/** 严格校验带绘制文字的档位；江恩的读数不能为空。 */
export function parseLabeledLevel(
  kind: string,
  value: unknown,
  index: number,
): LabeledDrawingLevel {
  const base = parseDrawingLevel(kind, value, index)
  const entry = value as Record<string, unknown>
  if (typeof entry.label !== 'string') {
    invalidDrawingParams(kind, `Level ${index} label must be a string.`)
  }
  return { ...base, label: entry.label }
}

/** 编辑器能力：比例始终可编辑，标签与布局来自形状声明。 */
function levelEditor(options: LevelListOptions<DrawingLevel>): LevelListEditor {
  return {
    labelEditable: options.labelEditable === true,
    layout: options.layout ?? 'rows',
  }
}

/**
 * 构造档位参数 codec。
 *
 * - `parse` 只接受当前形状：完整 level 对象数组；
 * - 显式开启 `legacyNumbers` 的种类，`migrate` 才把旧 `number[]` 迁移为 level 对象；
 * - 未声明历史形状的种类，`migrate` 走同一条严格解析。
 */
export function createLevelListCodec<TLevel extends DrawingLevel>(
  options: LevelListOptions<TLevel>,
): TypedParamsCodec<LevelListParams<TLevel>> {
  const { kind, defaults } = options
  const cloneDefaults = (): LevelListParams<TLevel> => ({ levels: cloneLevels(defaults) })
  const field: LevelListSettingField = {
    path: 'params.levels',
    label: '档位',
    kind: 'levelList',
    tab: DRAWING_SETTING_TAB.params,
    group: '档位',
    level: levelEditor(options),
  }

  /** 当前形状：完整档位对象数组。 */
  const parseLevels = (raw: Readonly<Record<string, unknown>>): LevelListParams<TLevel> => {
    const value = readLevelsArray(raw, kind)
    if (value === null) return cloneDefaults()
    return { levels: value.map((entry, index) => options.parseLevel(kind, entry, index)) }
  }

  /** 历史形状：旧 `number[]` 档位；迁移只发生在导入边界。 */
  const migrateLevels = (raw: Readonly<Record<string, unknown>>): LevelListParams<TLevel> => {
    const value = readLevelsArray(raw, kind)
    if (value === null) return cloneDefaults()
    if (!value.every(isFiniteNumber)) return parseLevels(raw)
    return {
      levels: value.map((ratio, index) =>
        options.parseLevel(
          kind,
          {
            ratio,
            color:
              options.colorForRatio?.(ratio) ??
              DRAWING_LEVEL_PALETTE[index % DRAWING_LEVEL_PALETTE.length]!,
            enabled: true,
          },
          index,
        ),
      ),
    }
  }

  return {
    defaults: cloneDefaults,
    parse: parseLevels,
    ...(options.legacyNumbers === true ? { migrate: migrateLevels } : {}),
    fields: () => [field],
  }
}

/** Compose the level list with the scalar parameters that its shape actually uses. */
export function withLevelParams<TLevel extends DrawingLevel, TFlags extends Record<string, unknown>>(
  ladder: TypedParamsCodec<LevelListParams<TLevel>>,
  flags: TypedParamsCodec<TFlags>,
): TypedParamsCodec<LevelListParams<TLevel> & TFlags> {
  return {
    defaults: () => ({ ...ladder.defaults(), ...flags.defaults() }),
    parse: (raw) => ({ ...ladder.parse(raw), ...flags.parse(raw) }),
    fields: () => [...ladder.fields(), ...flags.fields()],
    ...(ladder.migrate ? { migrate: (raw) => ({ ...ladder.migrate!(raw), ...flags.parse(raw) }) } : {}),
  }
}
