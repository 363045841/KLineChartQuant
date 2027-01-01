import { describe, expect, it } from 'vitest'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { makeSymbolSpec } from '../../../../data/__tests__/helpers/symbolSpecFixture'
import { symbolSpecIdentityKey } from '../../../../data/symbolIdentity'
import { priceAxisId } from '../../../../pane/axisGroups'
import { MAIN_PANE_ID } from '../../../../pane/types'
import { createTestChartStateKernel } from '../../../../state/__tests__/helpers/createTestChartStateKernel'
import { createComparisonState } from '../comparisonState'

describe('comparisonState', () => {
  it('external mutation of returned colors map does not alter store', () => {
    const m = createComparisonState()
    m.actions.setColors(new Map([['A', '#fff']]))
    const colors = m.readonly.colors() as Map<string, string>
    expect(() => colors.set('B', '#000')).toThrow()
    expect(m.readonly.colors().has('B')).toBe(false)
    expect(m.readonly.colors().get('A')).toBe('#fff')
  })

  it('setColors copies input map', () => {
    const m = createComparisonState()
    const input = new Map([['A', '#fff']])
    m.actions.setColors(input)
    input.set('B', '#000')
    expect(m.readonly.colors().has('B')).toBe(false)
  })

  it('stores immutable comparison specs and derives active from their count', () => {
    const m = createComparisonState()
    expect(m.readonly.active()).toBe(false)

    const specs: SymbolSpec[] = [makeSymbolSpec({ symbol: 'CMP', market: 'CN', period: 'W' })]
    m.actions.setSpecs(specs)

    const stored = m.readonly.specs.peek()
    expect(stored).toEqual(specs)
    expect(Object.isFrozen(stored)).toBe(true)
    expect(Object.isFrozen(stored[0])).toBe(true)
    expect(m.readonly.active()).toBe(true)

    m.actions.setSpecs([])
    expect(m.readonly.active()).toBe(false)
  })
})

describe('ChartStateKernel comparison selection transaction', () => {
  it('publishes comparison specs, colors and axis scale without an intermediate snapshot', () => {
    const kernel = createTestChartStateKernel()
    const axisId = priceAxisId(MAIN_PANE_ID)
    const snapshots: Array<{ specs: string[]; colors: string[]; scale: string | undefined }> = []
    const capture = () => {
      snapshots.push({
        specs: kernel.comparison.readonly.specs.peek().map((spec) => spec.instrument.symbol),
        colors: [...kernel.comparison.readonly.colors.peek().keys()],
        scale: kernel.axesState.readonly.configs.peek()[axisId]?.scale.type,
      })
    }
    kernel.comparison.readonly.specs.subscribe(capture)
    kernel.comparison.readonly.colors.subscribe(capture)
    kernel.axesState.readonly.configs.subscribe(capture)

    kernel.actions.setComparisonSpecs([
      makeSymbolSpec({ symbol: 'CMP', market: 'CN', period: 'D' }),
    ])

    expect(snapshots.length).toBeGreaterThan(0)
    expect(snapshots).toEqual(
      snapshots.map(() => ({
        specs: ['CMP'],
        colors: [symbolSpecIdentityKey(makeSymbolSpec({ symbol: 'CMP', market: 'CN' }))],
        scale: 'percent',
      })),
    )
  })

  it('setSymbols keeps existing comparison specs', () => {
    const kernel = createTestChartStateKernel()
    const comparison = makeSymbolSpec({ symbol: 'CMP', market: 'CN', period: 'D' })
    kernel.actions.setComparisonSpecs([comparison])

    kernel.actions.setSymbols([
      makeSymbolSpec({ symbol: 'MAIN', market: 'CN', period: 'D' }),
      makeSymbolSpec({ symbol: 'EXTRA', market: 'CN', period: 'D' }),
    ])

    expect(kernel.data.readonly.symbols.peek().map((spec) => spec.instrument.symbol)).toEqual([
      'MAIN',
      'EXTRA',
    ])
    expect(kernel.comparison.readonly.specs.peek()).toEqual([comparison])
  })

  it('keeps the primary viewport and renderer when comparisons are added', () => {
    const kernel = createTestChartStateKernel()

    kernel.actions.setComparisonSpecs([
      makeSymbolSpec({ symbol: 'CMP', market: 'CN', period: 'D' }),
    ])

    expect(kernel.dataLength$()).toBe(kernel.data.readonly.dataLength())
    expect(kernel.mode.readonly.dataView.peek()).toBe('kline')
    expect(kernel.mode.readonly.effectivePrimaryRenderer.peek()).toBe('candlestick')
  })
})
