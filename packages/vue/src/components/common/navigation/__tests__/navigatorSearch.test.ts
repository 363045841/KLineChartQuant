/** 公共 Navigator 搜索：页面与条目共用匹配排序、路径和键值。 */
import { IconSearch } from '@vue-src/icons/index.js'
import { describe, expect, it } from 'vitest'
import {
  navigatorSearchResultKey,
  navigatorSearchResultPath,
  searchNavigator,
} from '../impl/navigatorSearch.js'
import type { NavigatorGroup } from '../types.js'

const GROUPS: readonly NavigatorGroup[] = [
  {
    id: 'market',
    label: '市场',
    pages: [
      {
        id: 'connections',
        label: '数据源',
        icon: IconSearch,
        keywords: ['provider'],
        items: [],
      },
      {
        id: 'cache',
        label: '缓存',
        icon: IconSearch,
        keywords: ['cache'],
        items: [{ id: 'usage', label: '缓存用量', keywords: ['memory', 'memory'] }],
      },
    ],
  },
]

describe('navigatorSearch', () => {
  it.each([
    { query: '数据源', expected: ['connections'] },
    { query: 'provider', expected: ['connections'] },
    { query: '用量', expected: ['cache:usage'] },
    { query: 'memory', expected: ['cache:usage'] },
    { query: '不存在', expected: [] },
  ])('matches pages and items for $query', ({ query, expected }) => {
    expect(searchNavigator(GROUPS, query).map(navigatorSearchResultKey)).toEqual(expected)
  })

  it('builds item path from group and page labels', () => {
    const result = searchNavigator(GROUPS, '用量')[0]!
    expect(navigatorSearchResultPath(result)).toBe('市场 / 缓存')
  })
})
