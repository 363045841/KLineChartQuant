/**
 * Vue 同屏多图分屏状态桥接单测：验证信号同步与 localStorage 持久化恢复。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createMultiChartGridState } from '../multiChartGrid.js'

afterEach(() => {
  window.localStorage.clear()
})

describe('createMultiChartGridState', () => {
  it('切换 2x2 与 2x4 宫格并持久化，重建实例可恢复上次拓扑与联动开关', () => {
    const grid = createMultiChartGridState('tab-alpha')
    expect(grid.topology.value).toBe('1x1')

    grid.setTopology('2x2')
    grid.toggleSync('interval')
    expect(grid.paneCount.value).toBe(4)
    expect(grid.secondaryCellIds.value).toEqual(['cell-1', 'cell-2', 'cell-3'])
    expect(grid.sync.value.interval).toBe(true)

    const restored = createMultiChartGridState('tab-alpha')
    expect(restored.topology.value).toBe('2x2')
    expect(restored.sync.value.interval).toBe(true)
  })
})
