/** 统一导航服务公共入口：只导出契约与接线，历史端口留在 impl。 */
export {
  NAVIGATION_SERVICE,
  type NavigationHistoryPort,
  type NavigationHistoryState,
  type NavigationLayer,
  type NavigationLayerKind,
  type NavigationLayerMap,
  type NavigationService,
} from './types.js'
export {
  provideNavigationService,
  useNavigationService,
  useOrProvideNavigationService,
} from './impl/useNavigationService.js'
