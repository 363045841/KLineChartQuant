/** 绑定品种描述与响应式图标状态：合并远程矢量目录、渐进加载、候选链逐级回退与本地 DiceBear Glass 兜底。 */
import {
  computed,
  inject,
  type MaybeRefOrGetter,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
} from 'vue'
import type { SymbolLogoDirectory, SymbolLogoInput } from '../types.js'
import { resolveDicebearGlassDataUri } from './dicebearGlassFallback.js'
import { resolveSymbolLogo } from './resolveSymbolLogo.js'
import { SYMBOL_LOGO_DIRECTORY_KEY, useDefaultSymbolLogoDirectory } from './symbolLogoDirectory.js'

const TRADINGVIEW_LOGO_PREFIX = 'https://s3-symbol-logo.tradingview.com/'

export function useSymbolLogo(input: MaybeRefOrGetter<SymbolLogoInput | null | undefined>) {
  const directory: SymbolLogoDirectory =
    inject(SYMBOL_LOGO_DIRECTORY_KEY, undefined) ?? useDefaultSymbolLogoDirectory()
  const directoryUrl = shallowRef<string | null>(null)
  const failedUrls = shallowRef<ReadonlySet<string>>(new Set())
  const loadedUrls = shallowRef<ReadonlySet<string>>(new Set())
  let activeLookupId = 0
  let disposed = false

  onScopeDispose(() => {
    disposed = true
  })

  const descriptor = computed(() => {
    const current = toValue(input)
    return current ? resolveSymbolLogo(current) : null
  })

  watch(
    descriptor,
    (next) => {
      activeLookupId += 1
      const currentId = activeLookupId
      failedUrls.value = new Set()
      if (!next?.scannerTarget) {
        directoryUrl.value = null
        return
      }
      const cached = directory.peek(next.scannerTarget)
      if (cached !== undefined) {
        directoryUrl.value = cached
        return
      }
      directoryUrl.value = null
      void directory.lookup(next.scannerTarget).then((resolved) => {
        if (!disposed && currentId === activeLookupId) {
          directoryUrl.value = resolved
        }
      })
    },
    { immediate: true },
  )

  const orderedCandidates = computed<readonly string[]>(() => {
    const current = descriptor.value
    if (!current || current.kind === 'mock') return []
    const rawInput = toValue(input)
    const explicit = rawInput?.logoUrl?.trim()
    const merged: string[] = []
    if (explicit && current.candidates[0] === explicit) {
      merged.push(explicit)
    }
    if (directoryUrl.value && !merged.includes(directoryUrl.value)) {
      merged.push(directoryUrl.value)
    }
    for (const candidate of current.candidates) {
      if (!merged.includes(candidate)) merged.push(candidate)
    }
    return merged
  })

  const activeUrl = computed<string | null>(() => {
    const failed = failedUrls.value
    for (const url of orderedCandidates.value) {
      if (!failed.has(url)) return url
    }
    return null
  })

  const imageReady = computed<boolean>(() => {
    const current = activeUrl.value
    return Boolean(current && loadedUrls.value.has(current))
  })

  const isTradingViewSvg = computed<boolean>(() =>
    Boolean(activeUrl.value?.startsWith(TRADINGVIEW_LOGO_PREFIX)),
  )

  const fallbackUrl = computed<string>(() => resolveDicebearGlassDataUri(toValue(input)))

  function onImageLoad(url = activeUrl.value): void {
    if (!url || loadedUrls.value.has(url)) return
    const next = new Set(loadedUrls.value)
    next.add(url)
    loadedUrls.value = next
  }

  function onImageError(): void {
    const current = activeUrl.value
    if (!current) return
    const next = new Set(failedUrls.value)
    next.add(current)
    failedUrls.value = next
  }

  return {
    kind: computed(() => descriptor.value?.kind ?? 'brand'),
    activeUrl,
    fallbackUrl,
    imageReady,
    isTradingViewSvg,
    monogram: computed(() => descriptor.value?.monogram ?? '?'),
    onImageLoad,
    onImageError,
  }
}
