/** 设置控件注册表：kind 到组件与容器结构的唯一映射；新增字段只改这里。 */

import type { SettingKind } from '@363045841yyt/klinechart-core'
import type { Component } from 'vue'
import LabelsField from './LabelsField.vue'
import LevelListField from './LevelListField.vue'
import PointsField from './PointsField.vue'
import SettingsCheckbox from './SettingsCheckbox.vue'
import SettingsColor from './SettingsColor.vue'
import SettingsNumber from './SettingsNumber.vue'
import SettingsSelect from './SettingsSelect.vue'
import SettingsText from './SettingsText.vue'
import SettingsTextarea from './SettingsTextarea.vue'
import TimeframeField from './TimeframeField.vue'

/** 控件容器结构：inline 是标签+控件的单行，checkbox 是勾选框在左的布尔行，section 是标题+整行编辑器。 */
export type SettingsControlLayout = 'inline' | 'checkbox' | 'section'

export interface SettingsControlDefinition {
  readonly component: Component
  readonly layout: SettingsControlLayout
  readonly field?: boolean
  readonly drawing?: boolean
}

/** 全部设置 kind 的唯一注册表；SettingsFieldRow 不再判断 kind。 */
export const SETTINGS_CONTROLS: Readonly<Record<SettingKind, SettingsControlDefinition>> =
  Object.freeze({
    boolean: { component: SettingsCheckbox, layout: 'checkbox' },
    number: { component: SettingsNumber, layout: 'inline' },
    select: { component: SettingsSelect, layout: 'inline' },
    lineStyle: { component: SettingsSelect, layout: 'inline' },
    color: { component: SettingsColor, layout: 'inline', drawing: true },
    text: { component: SettingsText, layout: 'inline' },
    textarea: { component: SettingsTextarea, layout: 'section' },
    levelList: { component: LevelListField, layout: 'section' },
    labels: { component: LabelsField, layout: 'section', field: false, drawing: true },
    points: { component: PointsField, layout: 'section' },
    positionLevels: { component: PointsField, layout: 'section' },
    timeframe: { component: TimeframeField, layout: 'inline', field: false },
  })
