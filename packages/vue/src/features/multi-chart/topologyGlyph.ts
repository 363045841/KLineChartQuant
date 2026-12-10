/**
 * 宫格拓扑的几何投影：把 Core 的网格描述映射为统一的 SVG 图标矩形。
 *
 * 图标与真实布局共用同一份 `TopologyGrid`，因此新增拓扑不需要再手写两套 SVG。
 */
import type { MultiChartTopology, TopologyGrid } from '@363045841yyt/klinechart-core'
import { MULTI_CHART_TOPOLOGIES } from '@363045841yyt/klinechart-core'

/** 图标画布尺寸与内边距；与 18×14 的工具栏几何键线一致。 */
const GLYPH_WIDTH = 18
const GLYPH_HEIGHT = 14
const GLYPH_PADDING = 1
const GLYPH_GAP = 1.6

/** 一个窗格图标矩形，坐标已在图标 viewBox 内。 */
export interface TopologyGlyphRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** 读取拓扑的网格描述；未知 id 退回单图，避免图标空白。 */
export function topologyGridOf(topology: MultiChartTopology): TopologyGrid {
  return (
    MULTI_CHART_TOPOLOGIES.find((option) => option.id === topology)?.grid ?? {
      columns: 1,
      rows: 1,
      primaryRowSpan: 1,
    }
  )
}

/**
 * 计算拓扑图标的矩形集合。
 *
 * @param grid 网格描述；主图固定左上角并按 `primaryRowSpan` 跨行
 * @returns 按主图在前的顺序返回矩形
 */
export function topologyGlyphRects(grid: TopologyGrid): TopologyGlyphRect[] {
  const { columns, rows, primaryRowSpan } = grid
  const cellWidth = (GLYPH_WIDTH - GLYPH_PADDING * 2 - GLYPH_GAP * (columns - 1)) / columns
  const cellHeight = (GLYPH_HEIGHT - GLYPH_PADDING * 2 - GLYPH_GAP * (rows - 1)) / rows
  const primaryHeight = cellHeight * primaryRowSpan + GLYPH_GAP * (primaryRowSpan - 1)
  const rects: TopologyGlyphRect[] = [
    {
      x: GLYPH_PADDING,
      y: GLYPH_PADDING,
      width: cellWidth,
      height: primaryHeight,
    },
  ]
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      // 主图已单独绘制，跳过它覆盖的左上角单元。
      if (column === 0 && row < primaryRowSpan) continue
      rects.push({
        x: GLYPH_PADDING + column * (cellWidth + GLYPH_GAP),
        y: GLYPH_PADDING + row * (cellHeight + GLYPH_GAP),
        width: cellWidth,
        height: cellHeight,
      })
    }
  }
  return rects
}
