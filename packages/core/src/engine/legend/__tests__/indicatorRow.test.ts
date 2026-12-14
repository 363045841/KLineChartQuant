/**
 * 指标图例行投影：加载圈与错误条只由实例目录携带的唯一状态决定。
 */
import { describe, expect, it } from 'vitest'
import { createTestDefinitions } from '@/engine/indicators/__tests__/helpers/definitionsTestKit.js'
import { registerEmptyPlot } from '@/engine/indicators/__tests__/helpers/plotIndicatorTestKit.js'
import type {
  IndicatorInstanceDescriptor,
  IndicatorInstanceState,
} from '@/engine/indicators/instances/api/indicatorRenderBinding.js'
import { resolveThemeColors } from '@/foundation/tokens/index.js'
import { projectIndicator } from '../impl/projectLegendContext.js'

const definitions = createTestDefinitions()
registerEmptyPlot(definitions, 'ma')
const colors = resolveThemeColors('light', true)

/** 实例描述只声明状态差异，其余字段与目录投影保持一致。 */
function instance(state: IndicatorInstanceState): IndicatorInstanceDescriptor {
  return {
    instanceId: 'i1',
    definitionId: 'ma',
    paneId: 'main',
    ordinal: 0,
    hidden: false,
    state,
    inputs: {},
  }
}

describe('indicator legend row', () => {
  it.each<[IndicatorInstanceState, boolean, string | undefined]>([
    [{ status: 'loading' }, true, undefined],
    [{ status: 'ready' }, false, undefined],
    [{ status: 'error', error: 'invalid plot' }, false, 'invalid plot'],
  ])('$status 映射为加载圈与错误条', (state, loading, error) => {
    const row = projectIndicator(instance(state), undefined, [], 0, colors, definitions, 2)!

    expect(row.loading).toBe(loading)
    expect(row.error).toBe(error)
  })
})
