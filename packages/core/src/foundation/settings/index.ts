/** 通用设置契约的唯一入口；所有设置域只依赖这里。 */

export {
  EMPTY_SETTINGS_READING,
  fieldsForTab,
  readSettingPath,
  readSettings,
  type SettingsReading,
  settingTabs,
  settingValuesEqual,
  settingVisible,
  sharedSettingFields,
  withAxisAvailability,
  writeSettingPath,
} from './impl/settings.js'
export {
  MIXED,
  type LevelListEditor,
  type LevelListLayout,
  type LevelListSettingField,
  type Mixed,
  type SettingCondition,
  type SettingField,
  type SettingKind,
  type SettingOption,
  type SettingsPatch,
  type SettingsPreset,
  type SettingsSchema,
  type SettingsTab,
  type SettingsValues,
  type SettingValue,
} from './types.js'
