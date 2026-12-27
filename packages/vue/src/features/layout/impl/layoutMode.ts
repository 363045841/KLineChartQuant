/**
 * 视口布局模式实现：唯一监听窗口宽度并按共享断点派生 compact/wide。
 */
import { computed, inject, onScopeDispose, provide, shallowReadonly, shallowRef } from 'vue'
import {
  COMPACT_LAYOUT_MAX_WIDTH,
  LAYOUT_MODE,
  type LayoutMode,
  type LayoutModeService,
} from '../types.js'

/**
 * 按视口宽度解析布局模式。
 *
 * @param viewportWidth - 当前视口宽度（px）
 * @returns compact 或 wide
 */
export function resolveLayoutMode(viewportWidth: number): LayoutMode {
  return viewportWidth <= COMPACT_LAYOUT_MAX_WIDTH ? 'compact' : 'wide'
}

/**
 * 在当前作用域创建并唯一持有布局模式监听。
 *
 * @returns 供子树注入的布局模式服务
 */
export function provideLayoutMode(): LayoutModeService {
  const width = shallowRef(
    typeof window === 'undefined' ? COMPACT_LAYOUT_MAX_WIDTH + 1 : window.innerWidth,
  )
  const mode = computed(() => resolveLayoutMode(width.value))

  /** 只同步窗口宽度，模式由 computed 派生。 */
  function syncWidth(): void {
    width.value = window.innerWidth
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', syncWidth)
    onScopeDispose(() => window.removeEventListener('resize', syncWidth))
  }

  const service: LayoutModeService = { mode: shallowReadonly(mode) }
  provide(LAYOUT_MODE, service)
  return service
}

/**
 * 读取父级提供的布局模式；缺少宿主时显式失败。
 *
 * @returns 布局模式服务
 */
export function useLayoutMode(): LayoutModeService {
  const service = inject(LAYOUT_MODE, null)
  if (!service) throw new Error('LayoutMode was not provided by the host')
  return service
}

/**
 * 优先复用父级布局模式，没有时为当前独立组件树创建一份。
 *
 * @returns 当前子树使用的布局模式服务
 */
export function useOrProvideLayoutMode(): LayoutModeService {
  const shared = inject(LAYOUT_MODE, null)
  return shared ?? provideLayoutMode()
}
