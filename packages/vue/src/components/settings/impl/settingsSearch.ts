/** 设置搜索：只对目录中的页面与设置项做本地确定性匹配。 */
import type { SettingsGroup, SettingsItemDescriptor, SettingsPageDescriptor } from '../types.js'

export interface SettingsSearchResult<Page extends string = string> {
  readonly group: SettingsGroup<Page>
  readonly page: SettingsPageDescriptor<Page>
  readonly item?: SettingsItemDescriptor
}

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

/**
 * 计算标签匹配等级：完全匹配、前缀匹配、包含匹配。
 *
 * @param label 待匹配标签
 * @param parts 查询分词与紧凑查询
 * @returns 匹配等级；不匹配时为 null
 */
function labelMatch(label: string, parts: QueryParts): number | null {
  const value = compact(label)
  if (!parts.tokens.every((token) => value.includes(token))) return null
  if (value === parts.compact) return 0
  if (value.startsWith(parts.compact)) return 1
  return 2
}

/**
 * 判断查询词是否全部出现在关键词集合中。
 *
 * @param keywords 关键词集合
 * @param parts 查询分词与紧凑查询
 * @returns 是否匹配
 */
function keywordsMatch(keywords: readonly string[] | undefined, parts: QueryParts): boolean {
  if (!keywords?.length) return false
  const value = compact(keywords.join(' '))
  return parts.tokens.every((token) => value.includes(token))
}

/**
 * 返回搜索结果的唯一渲染键。
 *
 * @param result 搜索结果
 * @returns 页面与可选设置项组成的稳定键
 */
export function settingsSearchResultKey<Page extends string>(
  result: SettingsSearchResult<Page>,
): string {
  return result.item ? `${result.page.id}:${result.item.id}` : result.page.id
}

/**
 * 返回搜索结果的分组与页面路径文案。
 *
 * @param result 搜索结果
 * @returns 分组路径；设置项结果再带页面路径
 */
export function settingsSearchResultPath<Page extends string>(
  result: SettingsSearchResult<Page>,
): string {
  return result.item ? `${result.group.label} / ${result.page.label}` : result.group.label
}

/**
 * 在设置目录中搜索页面与设置项。
 *
 * @param groups 当前宿主可用的设置分组
 * @param query 用户输入
 * @returns 按相关度与目录顺序排列的结果
 */
export function searchSettings<Page extends string>(
  groups: readonly SettingsGroup<Page>[],
  query: string,
): SettingsSearchResult<Page>[] {
  const parts = queryParts(query)
  if (!parts) return []

  const matches: Array<SettingsSearchResult<Page> & { score: number; order: number }> = []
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
