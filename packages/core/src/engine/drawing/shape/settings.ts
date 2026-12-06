/**
 * 图元设置字段构造器：把样式、标签、点位与可见性统一成通用 SettingField。
 *
 * 形状类只需要声明能力（描边/填充/文字）和参数 codec；具体控件文案与排序在这里集中生成，
 * UI 不再按 kind 写分支，模板与批量编辑也复用同一份声明。
 */

import type { SettingField, SettingOption } from '@/foundation/settings/index.js'
import type { StyleSpec } from './types.js'

/** 图元设置页签；UI 只认这些声明，不再自行拼 tab。 */
export const DRAWING_SETTING_TAB = {
  style: '样式',
  params: '参数',
  text: '文本',
  points: '点位',
  visibility: '可见性',
} as const

/** 通用线型选项；与 DrawingStyle.strokeStyle 的可用子集一致。 */
export const DRAWING_LINE_STYLE_OPTIONS: readonly SettingOption[] = [
  { value: 'solid', label: '实线' },
  { value: 'dashed', label: '虚线' },
  { value: 'dotted', label: '点线' },
]

/** 延伸选项；与 LineExtend 一致。 */
export const DRAWING_EXTEND_OPTIONS: readonly SettingOption[] = [
  { value: 'none', label: '不延伸' },
  { value: 'left', label: '向左延伸' },
  { value: 'right', label: '向右延伸' },
  { value: 'both', label: '两端延伸' },
]

/** 描边字段；闭合填充图形的“线条”读作边框。 */
function strokeFields(fill: boolean): readonly SettingField[] {
  return [
    {
      path: 'style.stroke',
      label: fill ? '边框颜色' : '线条颜色',
      kind: 'color',
      tab: DRAWING_SETTING_TAB.style,
      group: '描边',
    },
    {
      path: 'style.strokeWidth',
      label: fill ? '边框宽度' : '线宽',
      kind: 'number',
      min: 1,
      max: 10,
      step: 1,
      tab: DRAWING_SETTING_TAB.style,
      group: '描边',
    },
    {
      path: 'style.strokeStyle',
      label: fill ? '边框样式' : '线型',
      kind: 'lineStyle',
      options: DRAWING_LINE_STYLE_OPTIONS,
      tab: DRAWING_SETTING_TAB.style,
      group: '描边',
    },
  ]
}

/** 填充字段。 */
function fillFields(): readonly SettingField[] {
  return [
    {
      path: 'style.fill',
      label: '填充颜色',
      kind: 'color',
      tab: DRAWING_SETTING_TAB.style,
      group: '填充',
    },
    {
      path: 'style.fillOpacity',
      label: '填充不透明度',
      kind: 'number',
      min: 0,
      max: 1,
      step: 0.05,
      tab: DRAWING_SETTING_TAB.style,
      group: '填充',
    },
  ]
}

/** 文字样式字段；文字内容归 labels 字段，颜色与字号仍属图元样式。 */
function textStyleFields(): readonly SettingField[] {
  return [
    {
      path: 'style.textColor',
      label: '文字颜色',
      kind: 'color',
      tab: DRAWING_SETTING_TAB.style,
      group: '文字',
    },
    {
      path: 'style.fontSize',
      label: '字号',
      kind: 'number',
      min: 8,
      max: 48,
      step: 1,
      tab: DRAWING_SETTING_TAB.style,
      group: '文字',
    },
  ]
}

/** 按样式能力生成全部样式字段。 */
export function styleSettings(spec: StyleSpec): readonly SettingField[] {
  return [
    ...(spec.stroke ? strokeFields(spec.fill) : []),
    ...(spec.fill ? fillFields() : []),
    ...(spec.text ? textStyleFields() : []),
  ]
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
    {
      path: 'zIndex',
      label: '层级',
      kind: 'number',
      min: 0,
      step: 1,
      tab: DRAWING_SETTING_TAB.visibility,
      group: '编辑',
      persistable: false,
      batchable: true,
    },
  ]
}

/** 线延伸字段；只给真正消费 extend 的线类使用。 */
export function extendField(): SettingField {
  return {
    path: 'extend',
    label: '延伸',
    kind: 'select',
    options: DRAWING_EXTEND_OPTIONS,
    tab: DRAWING_SETTING_TAB.params,
    group: '线段',
    persistable: true,
  }
}
