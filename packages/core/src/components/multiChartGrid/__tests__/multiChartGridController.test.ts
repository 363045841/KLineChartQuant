/**
 * MultiChartGridController 契约测试：覆盖 1/2/3/4/6/8 宫格切换、超界焦点回落、
 * 单格最大化、持久化恢复、拓扑网格派生及跨周期时间戳最近邻槽位对齐。
 */
import { describe, expect, it } from 'vitest'
import {
  createMultiChartGridController,
  findNearestVisibleFrameIndex,
  findNearestVisibleTimestampIndex,
  MULTI_CHART_TOPOLOGIES,
  type MultiChartGridSnapshot,
  topologyPaneCount,
} from '../index'

describe('createMultiChartGridController', () => {
  it('支持 1 / 2 / 3 / 4 / 6 / 8 宫格切换、单格最大化与缩减宫格时焦点自动回落', () => {
    let saved: MultiChartGridSnapshot | null = null
    const grid = createMultiChartGridController({
      load: () => null,
      save: (snapshot) => {
        saved = snapshot
      },
    })

    expect(grid.topology()).toBe('1x1')
    expect(grid.paneCount()).toBe(1)
    expect(grid.secondaryCellIds()).toEqual([])

    grid.setTopology('2x4')
    expect(grid.paneCount()).toBe(8)
    expect(grid.secondaryCellIds()).toHaveLength(7)
    expect(saved).toEqual({
      topology: '2x4',
      sync: { symbol: true, interval: false, crosshair: true, timeRange: false },
    })

    grid.focusCell('cell-6')
    grid.toggleMaximize()
    expect(grid.maximizedCellId()).toBe('cell-6')
    grid.toggleMaximize()
    expect(grid.maximizedCellId()).toBeNull()

    // 缩减到 2x2（cell-0..cell-3）时，原焦点 cell-6 超界应自动回落到主图 cell-0
    grid.setTopology('2x2')
    expect(grid.paneCount()).toBe(4)
    expect(grid.activeCellId()).toBe('cell-0')
  })

  it('每个拓扑的窗格数只由网格派生，主图跨行不额外占槽', () => {
    const grid = createMultiChartGridController()
    for (const option of MULTI_CHART_TOPOLOGIES) {
      const { columns, rows, primaryRowSpan } = option.grid
      expect(topologyPaneCount(option.grid)).toBe(columns * rows - (primaryRowSpan - 1))
      grid.setTopology(option.id)
      expect(grid.paneCount()).toBe(topologyPaneCount(option.grid))
      expect(grid.secondaryCellIds()).toHaveLength(grid.paneCount() - 1)
    }
  })

  it('越界的焦点格与最大化请求被忽略', () => {
    const grid = createMultiChartGridController()
    grid.setTopology('1x2')
    grid.focusCell('cell-9')
    expect(grid.activeCellId()).toBe('cell-0')
    grid.toggleMaximize('cell-9')
    expect(grid.maximizedCellId()).toBeNull()
  })

  it('维护四项联动开关，关闭十字线联动时立即清空广播并支持按时间戳最近邻对齐', () => {
    const grid = createMultiChartGridController()
    grid.broadcastCrosshair('cell-1', 1_760_000_000_000)
    expect(grid.crosshairBroadcast()).toEqual({
      sourceCellId: 'cell-1',
      timestamp: 1_760_000_000_000,
    })

    grid.toggleSync('crosshair')
    expect(grid.sync().crosshair).toBe(false)
    expect(grid.crosshairBroadcast()).toBeNull()

    // 跨周期时间戳对齐：日线与小时线时间戳不等距时取可见窗口内最近一根
    const timestamps = [1_000, 2_000, 5_000, 9_000, 14_000]
    expect(findNearestVisibleTimestampIndex(timestamps, 1, 3, 5_400)).toBe(1)
    expect(findNearestVisibleTimestampIndex(timestamps, 1, 3, 8_600)).toBe(2)
  })

  it('把广播时间戳映射为帧几何内的绝对逻辑索引', () => {
    const geometry = {
      range: { start: 2, end: 5 },
      kLineCenters: [0, 0, 0],
      data: [
        { timestamp: 1_000 },
        { timestamp: 2_000 },
        { timestamp: 3_000 },
        { timestamp: 4_000 },
        { timestamp: 5_000 },
        { timestamp: 6_000 },
      ],
    }
    // 可见窗口是 3_000..5_000：3_600 最近 4_000（绝对索引 3）
    expect(findNearestVisibleFrameIndex(geometry, 3_600)).toBe(3)
    expect(findNearestVisibleFrameIndex(geometry, null)).toBeNull()
    expect(findNearestVisibleFrameIndex(null, 3_600)).toBeNull()
  })
})
