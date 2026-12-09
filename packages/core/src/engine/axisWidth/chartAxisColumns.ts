import { batch, createSignal, type ReadonlySignal } from '../../foundation/reactivity/signal.js'
import type { ChartDom } from '../chart/types.js'
import type { AxisSide } from '../pane/axisGroups.js'
import type { ChartPaneLayout } from '../pane/index.js'
import type { OptionsStateModule } from '../state/optionsState.js'
import { layoutSideAxisColumns } from './impl/axisColumns.js'
import { resolveAxisBandFloor, resolveAxisWidth } from './impl/axisWidths.js'
import type { AxisWidths } from './types.js'

/** 图表级轴带：左右两侧各自一条，所有 Pane 共享同一绘图区边界。 */
export class ChartAxisColumns {
  private locked = false
  private readonly leftWidth
  private readonly rightWidth
  readonly left: ReadonlySignal<number>
  readonly right: ReadonlySignal<number>

  constructor(
    private readonly options: OptionsStateModule['readonly']['options'],
    private readonly layout: ChartPaneLayout,
    private readonly dom: ChartDom,
    private readonly defaultLabelWidth: number,
  ) {
    const initial = options.peek()
    this.left = this.leftWidth = createSignal(0)
    this.right = this.rightWidth = createSignal(
      resolveAxisBandFloor(initial.rightAxisWidth, initial.priceLabelWidth ?? defaultLabelWidth),
    )
  }

  unlock(): void {
    this.locked = false
  }

  commit(widths: AxisWidths): boolean {
    const options = this.options.peek()
    const panes = this.layout.getPaneRenderers().map((renderer) => renderer.getPane())
    const hasLeft = panes.some((pane) => pane.axes.some((axis) => axis.side === 'left'))
    const hasRight = panes.some((pane) => pane.axes.some((axis) => axis.side === 'right'))
    const previousLeft = this.left.peek()
    const previousRight = this.right.peek()
    const left = hasLeft
      ? resolveAxisWidth(options.leftAxisWidth, widths.left, this.locked ? previousLeft : null)
      : 0
    const rightFloor = resolveAxisBandFloor(
      options.rightAxisWidth,
      options.priceLabelWidth ?? this.defaultLabelWidth,
    )
    const right = hasRight
      ? resolveAxisWidth(rightFloor, widths.right, this.locked ? previousRight : null)
      : 0
    this.locked = true

    const columns = new Map(
      panes.map((pane) => {
        const sideIds = (side: AxisSide) =>
          pane.axes.filter((axis) => axis.side === side).map((axis) => axis.axisId)
        const leftColumns = layoutSideAxisColumns(sideIds('left'), widths.byAxis, left, 'left')
        const rightColumns = layoutSideAxisColumns(sideIds('right'), widths.byAxis, right, 'right')
        return [pane.id, [...leftColumns, ...rightColumns]] as const
      }),
    )
    this.layout.commitAxisColumns(columns, left, right)
    batch(() => {
      this.leftWidth.set(left)
      this.rightWidth.set(right)
    })
    if (this.dom.leftAxisLayer) {
      this.dom.leftAxisLayer.style.display = left > 0 ? 'block' : 'none'
      this.dom.leftAxisLayer.style.width = `${left}px`
    }
    if (this.dom.rightAxisLayer) this.dom.rightAxisLayer.style.width = `${right}px`
    return previousLeft !== left || previousRight !== right
  }
}
