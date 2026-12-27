/** 统一导航服务的 provide/inject 接线。 */
import { inject, onScopeDispose, provide } from 'vue'
import { createBrowserNavigationHistoryPort } from './browserHistoryPort.js'
import { createNavigationService } from './createNavigationService.js'
import {
  NAVIGATION_SERVICE,
  type NavigationService,
} from '../types.js'

/**
 * 在当前组件作用域创建并提供导航服务。
 * @returns 供子树注入的唯一导航服务实例。
 */
export function provideNavigationService(): NavigationService {
  if (typeof window === 'undefined') {
    throw new Error('NavigationService requires a browser environment with History API.')
  }
  const runtime = createNavigationService(createBrowserNavigationHistoryPort(window))
  provide(NAVIGATION_SERVICE, runtime.service)
  onScopeDispose(() => runtime.dispose())
  return runtime.service
}

/**
 * 读取最近的导航服务；不存在说明宿主未提供，直接显式失败。
 * @returns 导航服务实例。
 */
export function useNavigationService(): NavigationService {
  const service = inject(NAVIGATION_SERVICE, null)
  if (!service) throw new Error('NavigationService was not provided by the host')
  return service
}

/**
 * 优先复用父级导航服务，没有时为当前独立组件创建一份。
 * @returns 当前组件子树应使用的导航服务。
 */
export function useOrProvideNavigationService(): NavigationService {
  const shared = inject(NAVIGATION_SERVICE, null)
  return shared ?? provideNavigationService()
}
