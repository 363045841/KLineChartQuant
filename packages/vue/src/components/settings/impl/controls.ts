/** 设置控件注册表：kind 到组件与行布局的唯一映射；新增字段只改这里。 */

import type { SettingKind } from '@363045841yyt/klinechart-core'
import type { Component } from 'vue'
import LabelsField from './LabelsField.vue'
import LevelListField from './LevelListField.vue'
import PointsField from './PointsField.vue'
import SettingsColor from './SettingsColor.vue'
import SettingsNumber from './SettingsNumber.vue'
import SettingsSelect from './SettingsSelect.vue'
import SettingsText from './SettingsText.vue'
import SettingsTextarea from './SettingsTextarea.vue'
import SettingsToggle from './SettingsToggle.vue'
import TimeframeField from './TimeframeField.vue'

/** 控件在设置行里的布局：inline 单行标签+控件，block 区块标题+全宽编辑器。 */
export type SettingsControlLayout = 'inline' | 'block'

export interface SettingsControlDefinition {
  readonly component: Component
  readonly layout: SettingsControlLayout
  readonly field?: boolean
  readonly drawing?: boolean
}

/** 全部设置 kind 的唯一注册表；SettingsFieldRow 不再判断 kind。 */
export const SETTINGS_CONTROLS: Readonly<Record<SettingKind, SettingsControlDefinition>> =
  Object.freeze({
    boolean: { component: SettingsToggle, layout: 'inline' },
    number: { component: SettingsNumber, layout: 'inline' },
    select: { component: SettingsSelect, layout: 'inline' },
    lineStyle: { component: SettingsSelect, layout: 'inline' },
    color: { component: SettingsColor, layout: 'inline', drawing: true },
    text: { component: SettingsText, layout: 'inline' },
    textarea: { component: SettingsTextarea, layout: 'block' },
    levelList: { component: LevelListField, layout: 'block' },
    labels: { component: LabelsField, layout: 'block', field: false, drawing: true },
    points: { component: PointsField, layout: 'block' },
    positionLevels: { component: PointsField, layout: 'block' },
    timeframe: { component: TimeframeField, layout: 'inline', field: false },
  })
