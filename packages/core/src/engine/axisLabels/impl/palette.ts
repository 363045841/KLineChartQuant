/** 轴列主题色：普通刻度取坐标文字色，反相标签取十字标签文字色。 */
import type { ColorTokens } from '../../../foundation/tokens/index.js'
import type { AxisColumnPalette } from '../types.js'

/**
 * 从当前主题颜色解析轴列文字色。
 *
 * @param colors 当前主题的最终颜色 Token（已含预设、涨跌约定与用户覆盖）
 * @returns 普通标签与带底色标签各自的文字色
 */
export function resolveAxisPalette(colors: ColorTokens): AxisColumnPalette {
  return { text: colors.axisText, onBackground: colors.crosshairLabelText }
}
