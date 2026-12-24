// 网络搜索提供商设置组件层的导航状态。
export type WebSearchProviderViewState =
  { kind: 'overview' } | { kind: 'detail'; providerId: string }
