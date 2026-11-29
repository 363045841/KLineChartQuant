/**
 * 视口导航测试助手：先按 kind 收窄，再读取具体字段。
 *
 * 导航是 slots / latest / time 三元组，测试不应绕过 kind 直接取值。
 */
import type { LatestNavigation, PlotNavigation, SlotNavigation } from '../../navigation.js'

/** 取带缩放的导航；时间窗口导航没有缩放语义，直接失败。 */
export function plotNavigation(
  navigation: PlotNavigation,
): SlotNavigation | LatestNavigation {
  if (navigation.kind === 'time') {
    throw new Error('Expected plot navigation, received a time window')
  }
  return navigation
}

/** 取逐槽位导航；只有它携带 world scroll。 */
export function slotNavigation(navigation: PlotNavigation): SlotNavigation {
  if (navigation.kind !== 'slots') {
    throw new Error(`Expected slot navigation, received ${navigation.kind}`)
  }
  return navigation
}
