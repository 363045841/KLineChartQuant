/** 通用设置契约的唯一入口；所有设置域只依赖这里。 */

export {
  fieldsForTab,
  readSettingPath,
  readSettings,
  type SettingsReading,
  settingTabs,
  settingVisible,
  sharedSettingFields,
  writeSettingPath,
} from './impl/settings.js'
export {
  MIXED,
  type Mixed,
  type SettingCondition,
  type SettingField,
  type SettingKind,
  type SettingOption,
  type SettingsPatch,
  type SettingsSchema,
  type SettingsTab,
  type SettingsValues,
  type SettingValue,
} from './types.js'
