/**
 * 可编辑档位的共享模型：江恩与斐波那契工具共用同一份 level 数据与解析规则。
 *
 * 档位身份是数组索引；比例只参与几何，不再是标签的主键。带绘制文字的工具
 * （江恩）使用 `LabeledDrawingLevel`，Fib 只消费几何档位。
 *
 * `parse` 只归一化当前形状并忽略未知字段；`parseInput` 额外拒绝未知字段；
 * 旧文档的 `levels: number[]` 由 `migrate` 在导入边界一次性迁移。
 */

import type {
  LevelListEditor,
  LevelListLayout,
  LevelListSettingField,
} from '@/foundation/settings/index.js'
import { DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
import { invalidDrawingParams, invalidDrawingParamValue } from './base.js'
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
  /** 单个档位的解析器；形状自己决定是否要求 label，输入模式额外拒绝未知字段。 */
  readonly parseLevel: (kind: string, value: unknown, index: number, strict?: boolean) => TLevel
  /** 只有真实存在过 `number[]` 档位的种类才开启；开启后 `migrate` 才接受旧形状。 */
  readonly legacyNumbers?: boolean
  /** 旧 `number[]` 迁移时按比例取色；未命中时回落到调色板。 */
  readonly colorForRatio?: (ratio: number) => string | undefined
  /** 是否在编辑器里提供标签输入。 */
  readonly labelEditable?: boolean
  readonly layout?: LevelListLayout
}

/** 构造一个几何档位。 */
export function level(ratio: number, color: string, enabled = true): DrawingLevel {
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

/** 普通对象判定；数组与 null 都不是档位对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 读取 levels 数组；缺省返回 null，形状不符直接报错。 */
function readLevelsArray(
  raw: Readonly<Record<string, unknown>>,
  kind: string,
): ReadonlyArray<unknown> | null {
  const value = raw.levels
  if (value === undefined) return null
  if (!Array.isArray(value)) {
    invalidDrawingParamValue(kind, 'levels', 'an array of level objects')
  }
  return value
}

/** 按同一套字段校验档位对象；几何档位与带文字档位只差 label 字段。 */
function parseLevelFields(
  kind: string,
  value: unknown,
  index: number,
  labeled: false,
  strict: boolean,
): DrawingLevel
function parseLevelFields(
  kind: string,
  value: unknown,
  index: number,
  labeled: true,
  strict: boolean,
): LabeledDrawingLevel
function parseLevelFields(
  kind: string,
  value: unknown,
  index: number,
  labeled: boolean,
  strict: boolean,
): DrawingLevel | LabeledDrawingLevel {
  const path = `levels[${index}]`
  if (!isRecord(value)) {
    invalidDrawingParamValue(
      kind,
      path,
      labeled
        ? 'an object with ratio, color, enabled and label'
        : 'an object with ratio, color and enabled',
    )
  }
  if (strict) {
    const allowed = labeled ? ['ratio', 'color', 'enabled', 'label'] : ['ratio', 'color', 'enabled']
    const unknown = Object.keys(value).find((key) => !allowed.includes(key))
    if (unknown !== undefined) {
      invalidDrawingParams(
        kind,
        `Unknown field '${unknown}' in ${path}. Allowed fields: ${allowed.join(', ')}.`,
        `${path}.${unknown}`,
      )
    }
  }
  const ratio = value.ratio
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    invalidDrawingParamValue(kind, `${path}.ratio`, 'a finite number')
  }
  const color = value.color
  if (typeof color !== 'string' || color.length === 0) {
    invalidDrawingParamValue(kind, `${path}.color`, 'a non-empty color string')
  }
  const enabled = value.enabled
  if (typeof enabled !== 'boolean') {
    invalidDrawingParamValue(kind, `${path}.enabled`, 'a boolean (true or false)')
  }
  if (!labeled) return { ratio, color, enabled }
  const label = value.label
  if (typeof label !== 'string') {
    invalidDrawingParamValue(kind, `${path}.label`, 'a string')
  }
  return { ratio, color, enabled, label }
}

/** 校验几何档位：输入模式拒绝未知字段，持久化模式只取已知字段。 */
export function parseDrawingLevel(
  kind: string,
  value: unknown,
  index: number,
  strict = false,
): DrawingLevel {
  return parseLevelFields(kind, value, index, false, strict)
}

/** 校验带绘制文字的档位；江恩的读数不能为空。 */
export function parseLabeledLevel(
  kind: string,
  value: unknown,
  index: number,
  strict = false,
): LabeledDrawingLevel {
  return parseLevelFields(kind, value, index, true, strict)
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
 * - 未声明历史形状的种类，`migrate` 走同一条持久化解析。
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

  /** 当前形状：持久化模式忽略未知字段，输入模式拒绝未知字段。 */
  const parseLevels = (
    raw: Readonly<Record<string, unknown>>,
    strict: boolean,
  ): LevelListParams<TLevel> => {
    const value = readLevelsArray(raw, kind)
    if (value === null) return cloneDefaults()
    return {
      levels: value.map((entry, index) => options.parseLevel(kind, entry, index, strict)),
    }
  }

  /** 历史形状：旧 `number[]` 档位；迁移只发生在导入边界。 */
  const migrateLevels = (raw: Readonly<Record<string, unknown>>): LevelListParams<TLevel> => {
    const value = readLevelsArray(raw, kind)
    if (value === null) return cloneDefaults()
    if (!value.every(isFiniteNumber)) return parseLevels(raw, false)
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
          false,
        ),
      ),
    }
  }

  return {
    defaults: cloneDefaults,
    parse: (raw) => parseLevels(raw, false),
    parseInput: (raw) => parseLevels(raw, true),
    ...(options.legacyNumbers === true ? { migrate: migrateLevels } : {}),
    fields: () => [field],
  }
}

/** Compose the level list with the scalar parameters that its shape actually uses. */
export function withLevelParams<
  TLevel extends DrawingLevel,
  TFlags extends Record<string, unknown>,
>(
  ladder: TypedParamsCodec<LevelListParams<TLevel>>,
  flags: TypedParamsCodec<TFlags>,
): TypedParamsCodec<LevelListParams<TLevel> & TFlags> {
  const parseLadderInput = ladder.parseInput ?? ladder.parse
  const parseFlagsInput = flags.parseInput ?? flags.parse
  return {
    defaults: () => ({ ...ladder.defaults(), ...flags.defaults() }),
    parse: (raw) => ({ ...ladder.parse(raw), ...flags.parse(raw) }),
    parseInput: (raw) => ({ ...parseLadderInput(raw), ...parseFlagsInput(raw) }),
    fields: () => [...ladder.fields(), ...flags.fields()],
    ...(ladder.migrate
      ? { migrate: (raw) => ({ ...ladder.migrate!(raw), ...flags.parse(raw) }) }
      : {}),
  }
}
