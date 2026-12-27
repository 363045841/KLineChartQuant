/** 明暗模式唯一消费契约：工作区宿主或独立图表组合根提供，消费组件直接读取。 */
import type { ThemeMode } from '@363045841yyt/klinechart-core/config'
import { type InjectionKey, inject, provide, type Ref } from 'vue'

/** 外观模式所有者暴露给子树的最小读写契约。 */
export interface ThemeModeContext {
  readonly mode: Readonly<Ref<ThemeMode>>
  setMode(mode: ThemeMode): void
}

export const THEME_MODE: InjectionKey<ThemeModeContext> = Symbol('theme-mode')

/**
 * 将当前组件树的外观所有者提供给后代。
 *
 * @param context 外观模式读写上下文
 * @returns 原样返回上下文，供组合根继续使用
 */
export function provideThemeMode(context: ThemeModeContext): ThemeModeContext {
  provide(THEME_MODE, context)
  return context
}

/**
 * 读取宿主提供的明暗模式上下文；缺失说明组合根接线不完整，直接显式失败。
 *
 * @returns 明暗模式读写上下文
 */
export function useThemeMode(): ThemeModeContext {
  const context = inject(THEME_MODE, null)
  if (!context) throw new Error('Theme mode was not provided by the host')
  return context
}
