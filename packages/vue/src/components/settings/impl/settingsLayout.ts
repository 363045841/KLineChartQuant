/** 设置壳响应式模式：根据可用视口宽度选择宽屏双栏或 compact 单栏。 */
import { computed, onMounted, onScopeDispose, shallowRef } from 'vue'

export type SettingsLayoutMode = 'compact' | 'wide'

/** 设置弹窗在视口宽度不超过该值时使用 compact 全屏形态。 */
const SETTINGS_COMPACT_MAX_WIDTH = 719

/** 纯函数解析布局模式，便于独立验证阈值边界。 */
export function resolveSettingsLayout(viewportWidth: number): SettingsLayoutMode {
  return viewportWidth <= SETTINGS_COMPACT_MAX_WIDTH ? 'compact' : 'wide'
}

/** 订阅窗口宽度并派生唯一布局模式；响应式结果只由本所有者产生。 */
export function useSettingsLayout() {
  const width = shallowRef(
    typeof window === 'undefined' ? SETTINGS_COMPACT_MAX_WIDTH + 1 : window.innerWidth,
  )
  const mode = computed(() => resolveSettingsLayout(width.value))

  function syncWidth(): void {
    width.value = window.innerWidth
  }

  onMounted(() => {
    syncWidth()
    window.addEventListener('resize', syncWidth)
  })
  onScopeDispose(() => {
    window.removeEventListener('resize', syncWidth)
  })

  return { mode }
}
