/**
 * 品种搜索入口：把选择器的统一请求契约转成 Core 目录查询，
 * 未显式指定源时使用宿主给定的启用源集合。
 */
import {
  type MarketDataContext,
  searchInstruments,
} from '@363045841yyt/klinechart-core/market-data'
import type { SymbolSearchFn } from './useSymbolSearch.js'

/**
 * 创建绑定到指定行情实例的品种搜索函数。
 *
 * @param context 宿主行情实例
 * @param defaultSources 未显式指定源时的默认搜索范围
 * @returns 符合选择器契约的搜索函数
 */
export function createInstrumentSearch(
  context: MarketDataContext,
  defaultSources: () => ReadonlyArray<string>,
): SymbolSearchFn {
  return async (request) => {
    const { signal, sources, ...query } = request
    const result = await searchInstruments(context.registry, {
      ...query,
      signal,
      sources: sources ?? defaultSources(),
    })
    return result.instruments
  }
}
