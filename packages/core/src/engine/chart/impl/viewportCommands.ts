/**
 * 视口命令：平移、定位、测量提交与测量驱动的布局重排。
 *
 * 测量在这里只改变投影可用性；导航只能由明确的导航命令修改。
 */

import { batch } from '../../../foundation/reactivity/signal.js'
import { ChartDataViewId, isTimeShareDataView } from '../../../foundation/types/chartView.js'
import type { ChartAxisColumns } from '../../axisWidth/chartAxisColumns.js'
import type { AxisWidths } from '../../axisWidth/types.js'
import type { InteractionController } from '../../controller/interaction.js'
import type { ChartRenderer } from '../../frame/index.js'
import { priceAxisId } from '../../pane/axisGroups.js'
import type { ObjectAxesApi } from '../../pane/axisTypes.js'
import type { ChartPaneLayout } from '../../pane/index.js'
import type { ChartStateKernel } from '../../state/chartStateKernel.js'
import type { ViewportMeasurement } from '../../state/viewportState.js'
import type { ChartTimeNavigation } from '../../viewport/chartTimeNavigation.js'
import type { ChartDom } from '../types.js'

/** 视口命令依赖。 */
export interface ChartViewportCommandsDeps {
  readonly kernel: ChartStateKernel
  readonly timeNavigation: ChartTimeNavigation
  readonly axisColumns: ChartAxisColumns
  readonly layoutManager: ChartPaneLayout
  readonly renderer: ChartRenderer
  readonly interaction: InteractionController
  readonly axes: ObjectAxesApi
  readonly dom: ChartDom
  readonly scheduleDraw: () => void
  readonly publishView: () => void
  readonly finishNavigation: () => void
  readonly checkGapWhenIdle: () => void
}

/** 视口与轴宽的唯一命令入口。 */
export class ChartViewportCommands {
  /** 下一帧需要重排 pane；尺寸事件只置位。 */
  private resizePending = false

  constructor(private readonly deps: ChartViewportCommandsDeps) {}

  /** 按 K 线根数水平平移；正数向右。必须存在有效投影。 */
  scrollByBars(bars: number): void {
    if (!Number.isFinite(bars) || bars === 0) return
    const view = this.deps.kernel.viewport.readonly.viewSnapshot.peek()
    if (!view?.capabilities.allowPan) return
    const { min, max } = view.scrollBounds
    const target = Math.max(min, Math.min(view.scroll + bars * view.grid.step, max))
    if (this.panTo(target)) {
      this.deps.interaction.stopInertia()
      this.deps.finishNavigation()
    }
  }

  /** 提交拖动、惯性与程序定位共用的像素意图。 */
  panTo(scroll: number): boolean {
    if (!this.deps.timeNavigation.panTo(scroll)) return false
    this.deps.scheduleDraw()
    return true
  }

  /** 回到初始缩放并贴住最新端。 */
  scrollToRight(): void {
    this.deps.timeNavigation.scrollToLatest()
    this.deps.scheduleDraw()
    this.deps.finishNavigation()
  }

  /** 一次提交默认时间视图与价格轴状态。 */
  reset(): void {
    batch(() => {
      if (this.deps.kernel.mode.readonly.dataView.peek() === ChartDataViewId.KLine)
        this.deps.timeNavigation.reset()
      this.deps.axes.resetAxis(
        priceAxisId(this.deps.kernel.systemObjects.readonly.pricePaneId.peek()),
      )
    })
    this.deps.axisColumns.unlock()
    this.deps.scheduleDraw()
    this.deps.finishNavigation()
  }

  /** 提交本帧轴宽；列几何是唯一来源。 */
  commitAxisWidths(widths: AxisWidths): boolean {
    const changed = this.deps.axisColumns.commit(widths)
    this.deps.publishView()
    return changed
  }

  /**
   * 容器观察入口：`measurement` 为 null 表示当前不可测量，非 undefined 表示更新测量；
   * `undefined` 仅请求按当前测量重排。
   */
  resize(measurement?: ViewportMeasurement | null): void {
    batch(() => {
      if (measurement !== undefined)
        this.deps.kernel.viewport.commands.observeMeasurement(measurement)
      if (measurement !== null) this.updateLayout()
    })
  }

  /** 绘制帧内提交尺寸变化，统一重算 pane 内容区。 */
  commitPendingLayout(): void {
    if (!this.resizePending) return
    if (!this.deps.kernel.viewport.readonly.layout.peek()) return
    this.resizePending = false
    this.deps.layoutManager.layoutPanes()
  }

  private updateLayout(): void {
    const { kernel, dom, renderer, interaction } = this.deps
    const layout = kernel.viewport.readonly.layout.peek()
    if (!layout) return
    const timeShare = isTimeShareDataView(kernel.mode.readonly.dataView.peek())
    if (timeShare ? layout.plotWidth <= 0 : layout.viewWidth < 10 || layout.viewHeight < 10) return
    const layer = dom.canvasLayer
    if (layer) {
      const width = `${Math.round(layout.viewWidth * layout.dpr) / layout.dpr}px`
      const height = `${layout.viewHeight}px`
      if (layer.style.width !== width) layer.style.width = width
      if (layer.style.height !== height) layer.style.height = height
    }
    this.deps.axisColumns.unlock()
    this.resizePending = true
    renderer.clearCachedFrame()
    renderer.invalidateFrame()
    interaction.invalidateHover()
    this.deps.scheduleDraw()
    if (!timeShare) this.deps.checkGapWhenIdle()
  }
}
