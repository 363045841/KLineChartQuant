/**
 * 行情数据源数据层：把注册表、健康状态和地址表单输入投影为完整连接视图与显式动作。
 * 视图投影在顶层完成判别、标题、状态和地址形态；页面与组件只消费结果，不做兜底。
 */
import type {
  MarketConnection,
  MarketDataProvider,
  MarketProviderHealth,
} from '@363045841yyt/klinechart-core/market-data'
import { supportsLiveBars, supportsTimeShare } from '@363045841yyt/klinechart-core/market-data'
import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'
import { computed, ref } from 'vue'
import type {
  MarketConnectionAddressView,
  MarketConnectionView,
  MarketProviderStatus,
  MarketProviderView,
} from './types.js'
import { useMarketDataContext } from './useMarketDataContext.js'

/** 错误对象的可读消息。 */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** 连接可达不等于 Provider 可用，因此按 Provider 展示各自状态。 */
function statusOf(entry: MarketProviderHealth | undefined): MarketProviderStatus {
  if (!entry || entry.status === 'checking') return { label: '检测中', tone: 'checking' }
  if (entry.status === 'degraded') return { label: '部分可用', tone: 'warning' }
  if (entry.status === 'offline') return { label: '离线', tone: 'offline' }
  const label = entry.latencyMs === undefined ? '在线' : `在线 · ${entry.latencyMs}ms`
  return { label, tone: 'online' }
}

/** 只标注影响选择的差异；声明取 Connector 的观测，其次取注册声明。 */
function badgesOf(
  provider: MarketDataProvider,
  observation: MarketProviderHealth | undefined,
): readonly string[] {
  const view = { source: observation?.capabilities ?? provider.source.capabilities }
  const badges: string[] = []
  if (provider.catalog) badges.push('搜索')
  if (supportsLiveBars(view)) badges.push('实时')
  if (supportsTimeShare(view)) badges.push('分时')
  return badges
}

/** 由连接配置与表单输入生成地址行；只读与不可配置连接不产生输入状态。 */
function addressOf(
  connection: MarketConnection,
  inputs: Readonly<Record<string, string>>,
  errors: Readonly<Record<string, string>>,
): MarketConnectionAddressView | null {
  const fallback = connection.defaultBaseUrl
  if (fallback === undefined) return null
  const current = connection.baseUrl ?? fallback
  if (!connection.editable) return { kind: 'readonly', value: current }
  return {
    kind: 'editable',
    value: inputs[connection.id] ?? current,
    placeholder: fallback,
    error: errors[connection.id] ?? '',
  }
}

/** 按连接分组 Provider，并把地址输入与动作收敛为完整视图模型。 */
export function useMarketDataManagement() {
  const context = useMarketDataContext()
  const state = coreSignalToVueRef(context.registry.state)
  const health = coreSignalToVueRef(context.health.state)
  // 仅保存提交失败后仍需展示的用户输入；成功提交后立即删除，展示值回落到注册表。
  const inputs = ref<Record<string, string>>({})
  const errors = ref<Record<string, string>>({})
  const refreshing = ref(false)
  let pendingRefresh: Promise<void> | undefined

  /** 完整连接视图；每个成员都已在本层完成状态与形态归一化。 */
  const connections = computed<MarketConnectionView[]>(() => {
    const providers = [...state.value.providers.values()]
    return [...state.value.connections.values()].flatMap((connection): MarketConnectionView[] => {
      const members = providers.filter(
        (provider) => (provider.source.connectionId ?? provider.source.id) === connection.id,
      )
      if (members.length === 0) return []

      const providerViews = members.map((provider): MarketProviderView => {
        const policy = state.value.policies.get(provider.source.id)
        return {
          id: provider.source.id,
          name: provider.source.displayName,
          description: provider.source.description ?? '',
          enabled: policy?.enabled ?? true,
          status: statusOf(health.value[provider.source.id]),
          badges: badgesOf(provider, health.value[provider.source.id]),
        }
      })
      const [firstView, ...restViews] = providerViews
      if (!firstView) return []
      const connectionProviders: readonly [MarketProviderView, ...MarketProviderView[]] = [
        firstView,
        ...restViews,
      ]
      return [
        {
          id: connection.id,
          title: members.map((provider) => provider.source.displayName).join(' / '),
          networkConfigurable: (connection.baseUrl ?? connection.defaultBaseUrl) !== undefined,
          address: addressOf(connection, inputs.value, errors.value),
          providers: connectionProviders,
        },
      ]
    })
  })

  /** 删除已经失效的地址提交错误。 */
  function clearAddressError(id: string): void {
    if (errors.value[id] === undefined) return
    const next = { ...errors.value }
    delete next[id]
    errors.value = next
  }

  /**
   * 在输入框 change 边界直接提交地址。
   * 成功时清除本次表单输入并刷新该连接下 Provider 健康；失败时保留输入值与错误供用户修正。
   */
  function commitAddress(id: string, value: string): void {
    const connection = connections.value.find((item) => item.id === id)
    if (!connection || connection.address?.kind !== 'editable') return
    clearAddressError(id)
    inputs.value = { ...inputs.value, [id]: value }
    try {
      context.applyConnection(id, value)
      const next = { ...inputs.value }
      delete next[id]
      inputs.value = next
      const names = new Set(connection.providers.map((provider) => provider.id))
      void context.health.refresh({ names, force: true })
    } catch (error) {
      errors.value = { ...errors.value, [id]: errorMessage(error) }
    }
  }

  /** 一次提交搜索和行情使用策略，避免关闭后仍参与搜索。 */
  function setProviderEnabled(id: string, enabled: boolean): void {
    context.registry.setConfig(id, { enabled, searchEnabled: enabled })
  }

  /** 强制重新检测全部 Provider；同一时刻只保留一个检测请求。 */
  function refresh(): Promise<void> {
    if (pendingRefresh) return pendingRefresh
    refreshing.value = true
    pendingRefresh = context.health.refresh({ force: true }).finally(() => {
      refreshing.value = false
      pendingRefresh = undefined
    })
    return pendingRefresh
  }

  return {
    connections,
    refreshing,
    refresh,
    commitAddress,
    setProviderEnabled,
  }
}
