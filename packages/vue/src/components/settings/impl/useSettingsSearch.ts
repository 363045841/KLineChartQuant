/** 设置导航搜索：查询、结果、键盘高亮与设置目标跳转的单一状态。 */
import { computed, ref, watch } from 'vue'
import type { SettingsGroup, SettingsPageId, SettingsTarget } from '../types.js'
import { type SettingsSearchResult, searchSettings } from './settingsSearch.js'

/** 管理 Navigator 搜索输入与结果选择，选中后清除查询恢复目录视图。 */
export function useSettingsSearch(
  groups: () => readonly SettingsGroup<SettingsPageId>[],
  onSelect: (target: SettingsTarget<SettingsPageId>) => void,
) {
  const query = ref('')
  const activeResultIndex = ref(0)
  const hasQuery = computed(() => query.value.trim().length > 0)
  const results = computed(() => searchSettings(groups(), query.value))

  /** 清除当前查询并重置键盘高亮。 */
  function clearQuery(): void {
    query.value = ''
    activeResultIndex.value = 0
  }

  /** 选中搜索结果并立即恢复导航目录。 */
  function selectResult(result: SettingsSearchResult<SettingsPageId>): void {
    onSelect(
      result.item ? { page: result.page.id, item: result.item.id } : { page: result.page.id },
    )
    clearQuery()
  }

  /** 更新指针悬停的结果索引。 */
  function highlightResult(index: number): void {
    activeResultIndex.value = index
  }

  /** 搜索框内上下移动结果、回车跳转。 */
  function onKeydown(event: KeyboardEvent): void {
    if (!hasQuery.value) return
    const count = results.value.length
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (count > 0) activeResultIndex.value = (activeResultIndex.value + 1) % count
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (count > 0) activeResultIndex.value = (activeResultIndex.value - 1 + count) % count
    } else if (event.key === 'Enter') {
      const result = results.value[activeResultIndex.value]
      if (!result) return
      event.preventDefault()
      selectResult(result)
    }
  }

  watch(results, () => {
    activeResultIndex.value = 0
  })

  return {
    query,
    activeResultIndex,
    hasQuery,
    results,
    clearQuery,
    selectResult,
    highlightResult,
    onKeydown,
  }
}
