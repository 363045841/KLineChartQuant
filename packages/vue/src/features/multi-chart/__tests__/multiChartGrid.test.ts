/**
 * Vue 同屏多图分屏状态桥接单测：验证信号同步、工作区隔离的持久化恢复与顶栏路由。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createMultiChartGridState, resolveActiveTargetCell } from '../multiChartGrid.js'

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

  it('损坏的持久化快照回退到默认拓扑，不阻断挂载', () => {
    window.localStorage.setItem(
      '@363045841yyt/klinechart/multi-grid/v1:tab-broken',
      '{"topology":"9x9","sync":{"symbol":"yes"}}',
    )
    const grid = createMultiChartGridState('tab-broken')
    expect(grid.topology.value).toBe('1x1')
    expect(grid.sync.value.symbol).toBe(true)
  })
})

describe('resolveActiveTargetCell', () => {
  it('品种联动开启时永远路由主图', () => {
    expect(resolveActiveTargetCell(true, 'cell-1', new Set(['cell-1']))).toBe('cell-0')
  })

  it('品种联动关闭时只路由已注册的焦点副窗格', () => {
    expect(resolveActiveTargetCell(false, 'cell-1', new Set(['cell-1']))).toBe('cell-1')
    expect(resolveActiveTargetCell(false, 'cell-2', new Set(['cell-1']))).toBeNull()
    expect(resolveActiveTargetCell(false, 'cell-0', new Set(['cell-1']))).toBe('cell-0')
  })
})
