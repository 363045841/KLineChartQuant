/// <reference types="vite/client" />
/** 验证自选股面板数值列与表头右对齐契约，确保小数点、千分位与百分号按等宽数字纵列对齐。 */
import { describe, expect, it } from 'vitest'
import watchlistSource from '../WatchlistPanel.vue?raw'

const styleBlock = watchlistSource.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? ''

function ruleBody(selectorPattern: RegExp): string {
  const match = styleBlock.match(selectorPattern)
  return match?.[1] ?? ''
}

describe('WatchlistPanel numeric column alignment', () => {
  it('right-aligns column headers over tabular quote columns', () => {
    const headerSpan = ruleBody(/\.watchlist__columns\s+span\s*\{([^}]*)\}/)
    expect(headerSpan).toContain('text-align: right;')
    expect(headerSpan).not.toContain('text-align: center;')
  })

  it('right-aligns price, change, and percent cells with tabular numerals while keeping symbol left-aligned', () => {
    const quoteCells = ruleBody(
      /\.watchlist-row__price,\s*\.watchlist-row__change,\s*\.watchlist-row__percent\s*\{([^}]*)\}/,
    )
    expect(quoteCells).toContain('font-variant-numeric: tabular-nums;')
    expect(quoteCells).toContain('text-align: right;')
    expect(quoteCells).not.toContain('text-align: center;')

    const rowSelect = ruleBody(/\.watchlist-row__select\s*\{([^}]*)\}/)
    expect(rowSelect).toContain('text-align: left;')
  })
})
