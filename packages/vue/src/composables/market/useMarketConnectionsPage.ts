/**
 * 数据源设置页导航与搜索状态：概览/详情、过滤结果和空状态文案的唯一所有者。
 * 连接数据来自数据层投影；本层不复制连接对象，只保存选中连接的 id。
 */
import { computed, type Ref, ref, shallowRef, watch } from 'vue'
import type { MarketConnectionView, MarketConnectionViewState } from './types.js'

/** 连接可供搜索的文本：标题与成员 Provider 的名称、描述。 */
function searchableText(connection: MarketConnectionView): string {
  return [
    connection.title,
    ...connection.providers.flatMap((provider) => [provider.name, provider.description]),
  ]
    .join(' ')
    .toLowerCase()
}

/** 管理数据源页的概览/详情切换、搜索过滤与空状态推导。 */
export function useMarketConnectionsPage(
  connections: Readonly<Ref<readonly MarketConnectionView[]>>,
) {
  const view = shallowRef<MarketConnectionViewState>({ kind: 'overview' })
  const searchQuery = ref('')

  /** 搜索只过滤连接卡片；没有匹配项时整张卡片隐藏。 */
  const filteredConnections = computed<readonly MarketConnectionView[]>(() => {
    const keyword = searchQuery.value.trim().toLowerCase()
    if (!keyword) return connections.value
    return connections.value.filter((connection) => searchableText(connection).includes(keyword))
  })

  /** 当前详情连接；由连接列表和选中 id 实时派生，不保存对象副本。 */
  const selectedConnection = computed<MarketConnectionView | null>(() => {
    const current = view.value
    if (current.kind !== 'detail') return null
    return connections.value.find((connection) => connection.id === current.connectionId) ?? null
  })

  /** 空状态文案：区分宿主未注册数据源与搜索无匹配。 */
  const emptyMessage = computed(() => {
    if (connections.value.length === 0) return '暂无可用数据源'
    if (filteredConnections.value.length === 0) return '没有匹配的数据源'
    return ''
  })

  // 选中连接被宿主注销时，立即收敛回概览，避免停留在一个不存在的详情。
  watch(
    () => view.value.kind === 'detail' && selectedConnection.value === null,
    (missing) => {
      if (missing) view.value = { kind: 'overview' }
    },
    { flush: 'sync' },
  )

  /** 进入指定连接详情；连接不存在时忽略，不产生悬空导航状态。 */
  function openConnection(connectionId: string): void {
    if (!connections.value.some((connection) => connection.id === connectionId)) return
    view.value = { kind: 'detail', connectionId }
  }

  /** 返回数据源概览，保留搜索词。 */
  function openOverview(): void {
    view.value = { kind: 'overview' }
  }

  return {
    view,
    searchQuery,
    filteredConnections,
    selectedConnection,
    emptyMessage,
    openConnection,
    openOverview,
  }
}
