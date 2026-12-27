/** 测试用明暗模式上下文：复用真实契约，状态由用例自己持有。 */
import type { ThemeMode } from '@363045841yyt/klinechart-core/config'
import { shallowReadonly, shallowRef } from 'vue'
import type { ThemeModeContext } from '../useThemeMode.js'

/**
 * 创建可由用例直接读写的明暗模式上下文。
 *
 * @param initial 初始模式
 * @returns 明暗模式上下文
 */
export function createThemeModeFixture(initial: ThemeMode = 'dark'): ThemeModeContext {
  const mode = shallowRef<ThemeMode>(initial)
  return {
    mode: shallowReadonly(mode),
    setMode: (next) => {
      mode.value = next
    },
  }
}
