// 集合页导航测试：有效视图由实体集合派生，源导航目标不回写。
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useCollectionPage } from '../useCollectionPage.js'

describe('useCollectionPage', () => {
  it('derives fallback and revalidates without writing the source target', () => {
    const items = ref<readonly { id: string }[]>([{ id: 'a' }])
    const page = useCollectionPage({
      items: () => items.value,
      searchText: (item) => item.id,
    })

    page.openDetail('a')
    expect(page.view.value).toEqual({ kind: 'detail', itemId: 'a' })

    items.value = []
    expect(page.view.value).toEqual({ kind: 'overview' })
    expect(page.selected.value).toBeNull()

    items.value = [{ id: 'a' }]
    expect(page.view.value).toEqual({ kind: 'detail', itemId: 'a' })

    page.openOverview()
    expect(page.view.value).toEqual({ kind: 'overview' })
  })
})
