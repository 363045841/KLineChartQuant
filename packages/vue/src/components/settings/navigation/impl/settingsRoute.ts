/** 设置路由纯函数：所有状态转换只在这里定义，不依赖 Vue 或 DOM。 */
import type { SettingsPageId, SettingsTarget } from '../../types.js'
import type { SettingsRoute } from '../types.js'

/** 创建关闭路由。 */
export function closedSettingsRoute(): SettingsRoute {
  return { kind: 'closed' }
}

/** 创建 Navigator 根屏路由。 */
export function navigatorSettingsRoute(): SettingsRoute {
  return { kind: 'navigator' }
}

/** 创建详情页路由。 */
export function detailSettingsRoute(target: SettingsTarget<SettingsPageId>): SettingsRoute {
  return { kind: 'detail', target }
}

/** 计算返回后的路由：详情回 Navigator，Navigator 关闭，关闭态保持不变。 */
export function backSettingsRoute(route: SettingsRoute): SettingsRoute {
  switch (route.kind) {
    case 'detail':
      return navigatorSettingsRoute()
    case 'navigator':
      return closedSettingsRoute()
    case 'closed':
      return route
  }
}
