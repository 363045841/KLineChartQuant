/**
 * 本地确定性 DiceBear Glass 毛玻璃渐变兜底生成：
 * 按品种身份稳定产出圆形 SVG data URI，零外部网络请求、离线可用且不泄漏任何代码或搜索词。
 */
import { createAvatar } from '@dicebear/core'
import * as glass from '@dicebear/glass'
import type { SymbolLogoInput } from '../types.js'

const fallbackCache = new Map<string, string>()

export function symbolFallbackSeed(input: SymbolLogoInput | null | undefined): string {
  if (!input) return 'klinechartquant'
  const source = input.source?.trim().toLowerCase() ?? ''
  const exchange = input.exchange?.trim().toLowerCase() ?? ''
  const symbol = input.symbol.trim().toLowerCase() || 'symbol'
  return [source, exchange, symbol].filter(Boolean).join(':') || 'klinechartquant'
}

export function resolveDicebearGlassDataUri(input: SymbolLogoInput | null | undefined): string {
  const seed = symbolFallbackSeed(input)
  const cached = fallbackCache.get(seed)
  if (cached) return cached
  const uri = createAvatar(glass, { seed, radius: 50 }).toDataUri()
  fallbackCache.set(seed, uri)
  return uri
}
