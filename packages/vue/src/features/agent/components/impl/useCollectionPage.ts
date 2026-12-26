// 集合页导航：统一概览/创建/详情切换、搜索过滤与选中项缺失回退。
import { computed, ref, shallowRef, watch } from 'vue'

export type CollectionPageViewState =
  | { kind: 'overview' }
  | { kind: 'create' }
  | { kind: 'detail'; itemId: string }

/**
 * 管理一组实体的列表搜索和详情页导航状态。
 *
 * @param options 实体列表与可搜索文本投影
 * @returns 视图状态、搜索词、过滤结果与导航命令
 */
export function useCollectionPage<T extends { id: string }>(options: {
  readonly items: () => readonly T[]
  readonly searchText: (item: T) => string
}) {
  const view = shallowRef<CollectionPageViewState>({ kind: 'overview' })
  const search = ref('')
  const filtered = computed(() => {
    const query = search.value.trim().toLowerCase()
    if (!query) return options.items()
    return options.items().filter((item) =>
      options.searchText(item).toLowerCase().includes(query),
    )
  })
  const selected = computed(() => {
    const current = view.value
    if (current.kind !== 'detail') return null
    return options.items().find((item) => item.id === current.itemId) ?? null
  })

  watch(
    () => (view.value.kind === 'detail' ? selected.value : null),
    (item) => {
      if (view.value.kind === 'detail' && item === null) view.value = { kind: 'overview' }
    },
    { flush: 'sync' },
  )

  /** 返回概览页。 */
  function openOverview(): void {
    view.value = { kind: 'overview' }
  }

  /** 进入新建流程。 */
  function openCreate(): void {
    view.value = { kind: 'create' }
  }

  /** 进入指定实体详情；实体不存在时忽略。 */
  function openDetail(itemId: string): void {
    if (!options.items().some((item) => item.id === itemId)) return
    view.value = { kind: 'detail', itemId }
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
