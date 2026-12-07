/**
 * 图元设置字段构造器：把样式、标签、点位与可见性统一成通用 SettingField。
 *
 * 形状类只声明样式能力与参数 codec；样式字段直接映射 `StyleFieldSpec`，
 * 文案、控件和默认值不再各维护一份。UI 不再按 kind 写分支。
 */

import type { SettingField, SettingOption } from '@/foundation/settings/index.js'
import { DRAWING_TEXT_STYLE_GROUP, type StyleSpec } from './style.js'

/** 图元设置页签；UI 只认这些声明，不再自行拼 tab。 */
export const DRAWING_SETTING_TAB = {
  style: '样式',
  params: '参数',
  text: '文本',
  points: '点位',
  visibility: '可见性',
} as const

/** 延伸选项；与 LineExtend 一致。 */
const DRAWING_EXTEND_OPTIONS: readonly SettingOption[] = [
  { value: 'none', label: '不延伸' },
  { value: 'left', label: '向左延伸' },
  { value: 'right', label: '向右延伸' },
  { value: 'both', label: '两端延伸' },
]

/** 把样式字段声明映射成设置字段；文字外观和内容共用文本页，其余走样式页。 */
function styleSettingField(field: StyleSpec['fields'][number]): SettingField {
  return {
    path: `style.${field.path}`,
    label: field.label,
    kind: field.kind,
    tab: field.group === DRAWING_TEXT_STYLE_GROUP
      ? DRAWING_SETTING_TAB.text
      : DRAWING_SETTING_TAB.style,
    group: field.group,
    ...(field.kind === 'number' ? { min: field.min, max: field.max, step: field.step } : {}),
    ...(field.kind === 'lineStyle' || field.kind === 'select'
      ? { options: field.options }
      : {}),
  }
}

/** 按形状的样式声明生成全部样式字段。 */
export function styleSettings(spec: StyleSpec): readonly SettingField[] {
  return spec.fields.map(styleSettingField)
}

/** 标签编辑器字段：目标选择、文字与位置由同一个控件处理。 */
export function labelsField(): SettingField {
  return {
    path: 'labels',
    label: '文本',
    kind: 'labels',
    tab: DRAWING_SETTING_TAB.text,
    /** 模板保存文字样式，不保存用户输入的文字内容。 */
    persistable: false,
    batchable: false,
  }
}

/** 文字类图元的内容字段；与几何标签完全分开。 */
export function textField(): SettingField {
  return {
    path: 'text',
    label: '文本',
    kind: 'textarea',
    tab: DRAWING_SETTING_TAB.text,
    batchable: false,
  }
}

/** 锚点点位字段。 */
export function pointsField(): SettingField {
  return {
    path: 'anchors',
    /** 页签与分组已经表达“点位/锚点”，行内不再重复标题。 */
    label: '',
    kind: 'points',
    tab: DRAWING_SETTING_TAB.points,
    group: '锚点',
    persistable: false,
    batchable: false,
  }
}

/** 通用可见性字段。 */
export function visibilityFields(): readonly SettingField[] {
  return [
    {
      path: 'timeframeVisibility',
      label: '周期可见性',
      kind: 'timeframe',
      tab: DRAWING_SETTING_TAB.visibility,
      group: '显示',
      persistable: false,
    },
    {
      path: 'visible',
      label: '显示',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.visibility,
      group: '显示',
      persistable: false,
    },
    {
      path: 'locked',
      label: '锁定',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.visibility,
      group: '编辑',
      persistable: false,
    },
  ]
}

/** 线延伸字段；只给真正消费 extend 的形状使用。 */
export function extendField(
  placement: {
    readonly tab?: string
    readonly group?: string
  } = {},
): SettingField {
  return {
    path: 'extend',
    label: '延伸',
    kind: 'select',
    options: DRAWING_EXTEND_OPTIONS,
    tab: placement.tab ?? DRAWING_SETTING_TAB.params,
    group: placement.group ?? '线段',
    persistable: true,
  }
}

/**
 * 按轴状态归零“仅对数轴可用”的形状参数。
 *
 * 可用性声明复用设置字段的 `requiresLogScale`：非对数轴时字段被禁用，参数也必须按
 * 关闭解析，否则 UI 与几何会给出两套口径。调用点只有 `resolveShapeGeometry` 一处，
 * 形状自己只读已归零的参数。
 *
 * @param params 已解析的形状参数
 * @param fields 该形状的设置字段声明
 * @param context 当前轴状态；`logScale` 为实际生效的对数判定
 * @returns 归零后的参数；无受限字段或轴为对数时原样返回
 */
export function applyAxisGates(
  params: Record<string, unknown>,
  fields: readonly SettingField[],
  context: { readonly logScale: boolean },
): Record<string, unknown> {
  if (context.logScale) return params
  const gated = fields.filter((field) => field.requiresLogScale === true)
  if (gated.length === 0) return params
  const next = { ...params }
  for (const field of gated) {
    if (field.path.startsWith('params.')) next[field.path.slice('params.'.length)] = false
  }
  return next
}
