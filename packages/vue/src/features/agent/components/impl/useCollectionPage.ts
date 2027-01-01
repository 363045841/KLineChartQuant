// 集合页导航：源导航状态只由命令写入，当前有效视图由实体集合派生，不回写源状态。
import { computed, ref, shallowRef } from 'vue'

type CollectionPageViewState =
  { kind: 'overview' } | { kind: 'create' } | { kind: 'detail'; itemId: string }

/**
 * 管理一组实体的列表搜索和详情页导航状态。
 *
 * @param options 实体列表与可搜索文本投影
 * @returns 有效视图状态、搜索词、过滤结果与导航命令
 */
export function useCollectionPage<T extends { id: string }>(options: {
  readonly items: () => readonly T[]
  readonly searchText: (item: T) => string
}) {
  const sourceView = shallowRef<CollectionPageViewState>({ kind: 'overview' })
  const search = ref('')
  const filtered = computed(() => {
    const query = search.value.trim().toLowerCase()
    if (!query) return options.items()
    return options.items().filter((item) => options.searchText(item).toLowerCase().includes(query))
  })
  const selected = computed(() => {
    const current = sourceView.value
    if (current.kind !== 'detail') return null
    return options.items().find((item) => item.id === current.itemId) ?? null
  })
  const view = computed<CollectionPageViewState>(() => {
    const current = sourceView.value
    if (current.kind !== 'detail') return current
    return selected.value ? current : { kind: 'overview' }
  })

  /** 返回概览页。 */
  function openOverview(): void {
    sourceView.value = { kind: 'overview' }
  }

  /** 进入新建流程。 */
  function openCreate(): void {
    sourceView.value = { kind: 'create' }
  }

  /** 进入指定实体详情；实体不存在时忽略。 */
  function openDetail(itemId: string): void {
    if (!options.items().some((item) => item.id === itemId)) return
    sourceView.value = { kind: 'detail', itemId }
  }

  return {
    view,
    search,
    filtered,
    selected,
    openOverview,
    openCreate,
    openDetail,
  }
}
