/** Navigator 搜索：页面与条目共用同一份排序、路径和键值计算。 */
import type { NavigatorGroup, NavigatorSearchResult } from '../types.js'

interface QueryParts {
  readonly tokens: readonly string[]
  readonly compact: string
}

const normalize = (value: string): string => value.normalize('NFKC').toLowerCase()
const compact = (value: string): string => normalize(value).replace(/\s+/g, '')

function queryParts(query: string): QueryParts | null {
  const normalized = normalize(query).trim()
  if (!normalized) return null
  const tokens = normalized.split(/\s+/).filter(Boolean).map(compact)
  if (tokens.length === 0) return null
  return { tokens, compact: compact(query) }
}

/** 计算标签与查询的匹配等级：完全匹配、前缀匹配、包含匹配。 */
function labelMatch(label: string, parts: QueryParts): number | null {
  const value = compact(label)
  if (!parts.tokens.every((token) => value.includes(token))) return null
  if (value === parts.compact) return 0
  if (value.startsWith(parts.compact)) return 1
  return 2
}

/** 判断查询词是否全部包含在关键词中。 */
function keywordsMatch(keywords: readonly string[] | undefined, parts: QueryParts): boolean {
  if (!keywords?.length) return false
  const value = compact(keywords.join(' '))
  return parts.tokens.every((token) => value.includes(token))
}

/** 搜索结果在列表中的稳定键。 */
export function navigatorSearchResultKey(result: NavigatorSearchResult): string {
  return result.item ? `${result.page.id}:${result.item.id}` : result.page.id
}

/** 搜索结果路径：分组 / 页面，不拼接条目以保持结果行简洁。 */
export function navigatorSearchResultPath(result: NavigatorSearchResult): string {
  return result.item ? `${result.group.label} / ${result.page.label}` : result.group.label
}

/** 在完整 Navigator 目录上执行搜索并按得分与声明顺序排序。 */
export function searchNavigator(
  groups: readonly NavigatorGroup[],
  query: string,
): NavigatorSearchResult[] {
  const parts = queryParts(query)
  if (!parts) return []

  const matches: Array<NavigatorSearchResult & { score: number; order: number }> = []
  let order = 0
  for (const group of groups) {
    for (const page of group.pages) {
      const pageOrder = order++
      const pageLabel = labelMatch(page.label, parts)
      const pageScore =
        pageLabel !== null
          ? 4
          : keywordsMatch(page.keywords, parts)
            ? 5
            : labelMatch(group.label, parts) !== null
              ? 6
              : null
      if (pageScore !== null) matches.push({ group, page, score: pageScore, order: pageOrder })

      for (const item of page.items) {
        const itemOrder = order++
        const itemLabel = labelMatch(item.label, parts)
        const score =
          itemLabel !== null ? itemLabel : keywordsMatch(item.keywords, parts) ? 3 : null
        if (score !== null) matches.push({ group, page, item, score, order: itemOrder })
      }
    }
  }

  return matches
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .map(({ group, page, item }) => (item ? { group, page, item } : { group, page }))
}
