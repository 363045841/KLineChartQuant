/**
 * 可编辑档位的共享模型：江恩与斐波那契工具共用同一份 level 数据与解析规则。
 *
 * `parse` 只接受当前形状（完整 level 对象）；旧文档的 `levels: number[]` 由 `migrate`
 * 在导入边界一次性迁移。几何与标签层不再兼容历史形状。
 */

import type { SettingField } from '@/foundation/settings/index.js'
import { DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
import { invalidDrawingParams } from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import type { TypedParamsCodec } from './types.js'

/** 一个可编辑档位。 */
export type DrawingLevel = {
  readonly ratio: number
  readonly color: string
  readonly enabled: boolean
  readonly label: string
}

/** 档位参数形状。 */
export type LevelListParams = {
  levels: DrawingLevel[]
}

/** 构造档位 codec 的选项。 */
export interface LevelListOptions {
  /** 用于错误信息的 kind。 */
  readonly kind: string
  readonly defaults: readonly DrawingLevel[]
  /** 只有真实存在过 `number[]` 档位的种类才开启；开启后 `migrate` 才接受旧形状。 */
  readonly legacyNumbers?: boolean
  /** 旧 `number[]` 迁移时按比例取色；未命中时回落到调色板。 */
  readonly colorForRatio?: (ratio: number) => string | undefined
  /** UI 是否允许修改比例；按 ratio 作为标签身份的 Fib 档位为 false。 */
  readonly ratioEditable?: boolean
}

/** 构造一个档位。 */
export function level(
  ratio: number,
  color: string,
  label = String(ratio),
  enabled = true,
): DrawingLevel {
  return { ratio, color, label, enabled }
}

/** 深拷贝档位表。 */
function cloneLevels(levels: readonly DrawingLevel[]): DrawingLevel[] {
  return levels.map((entry) => ({ ...entry }))
}

/** 是否为有限数字；旧档位迁移用。 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 严格校验单个档位；缺字段直接报错，不在解析阶段补默认值。 */
function parseLevel(kind: string, value: unknown, index: number): DrawingLevel {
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
  if (typeof entry.label !== 'string') {
    invalidDrawingParams(kind, `Level ${index} label must be a string.`)
  }
  return {
    ratio: entry.ratio,
    color: entry.color,
    enabled: entry.enabled,
    label: entry.label,
  }
}

/**
 * 构造档位参数 codec。
 *
 * - `parse` 只接受当前形状：完整 level 对象数组；
 * - 显式开启 `legacyNumbers` 的种类，`migrate` 才把旧 `number[]` 迁移为 level 对象；
 * - 未声明历史形状的种类，`migrate` 走同一条严格解析。
 */
export function createLevelListCodec(options: LevelListOptions): TypedParamsCodec<LevelListParams> {
  const { kind, defaults } = options
  const cloneDefaults = (): LevelListParams => ({ levels: cloneLevels(defaults) })
  const field: SettingField = {
    path: 'params.levels',
    label: '档位',
    kind: 'levelList',
    tab: DRAWING_SETTING_TAB.params,
    group: '档位',
    ratioEditable: options.ratioEditable !== false,
  }

  /** 当前形状：完整档位对象数组。 */
  const parseLevels = (raw: Readonly<Record<string, unknown>>): LevelListParams => {
    const value = raw.levels
    if (value === undefined) return cloneDefaults()
    if (!Array.isArray(value)) {
      invalidDrawingParams(kind, 'Levels must be an array.')
    }
    return { levels: value.map((entry, index) => parseLevel(kind, entry, index)) }
  }

  /** 历史形状：旧 Fib 的 number[] 档位；迁移只发生在导入边界。 */
  const migrateLevels = (raw: Readonly<Record<string, unknown>>): LevelListParams => {
    const value = raw.levels
    if (value === undefined) return cloneDefaults()
    if (!Array.isArray(value)) {
      invalidDrawingParams(kind, 'Levels must be an array.')
    }
    if (!value.every(isFiniteNumber)) return parseLevels(raw)
    return {
      levels: value.map((ratio, index) => ({
        ratio,
        color:
          options.colorForRatio?.(ratio) ??
          DRAWING_LEVEL_PALETTE[index % DRAWING_LEVEL_PALETTE.length]!,
        enabled: true,
        label: String(ratio),
      })),
    }
  }

  return {
    defaults: cloneDefaults,
    parse: parseLevels,
    ...(options.legacyNumbers === true ? { migrate: migrateLevels } : {}),
    fields: () => [field],
  }
}
