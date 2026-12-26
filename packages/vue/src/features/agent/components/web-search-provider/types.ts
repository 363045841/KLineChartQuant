// 网络搜索提供商设置组件层的导航状态与搜索方式取值。
export type WebSearchProviderViewState =
  | { kind: 'overview' }
  | { kind: 'detail'; providerId: string }

/** 搜索方式：自动切换（任意提供商）或固定使用指定提供商。 */
export type WebSearchProviderMode = 'any' | 'provider'
