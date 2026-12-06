// 全部内置图表设置随布局归档，业务扩展字段不进入布局文档。
import { type ChartSettings, DEFAULT_SETTINGS } from '../../../foundation/config/chartSettings.js'

/** 只复制已声明的图表设置和颜色预设，排除扩展业务字段。 */
export function selectLayoutSettings(settings: Partial<ChartSettings>): Partial<ChartSettings> {
  const entries = DEFAULT_SETTINGS.filter(({ path }) => settings[path] !== undefined).map(
    ({ path }) => [path, settings[path]],
  )
  return {
    ...Object.fromEntries(entries),
    ...(settings.colorPresetSettings === undefined
      ? {}
      : { colorPresetSettings: settings.colorPresetSettings }),
  }
}
