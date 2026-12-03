/**
 * 序列切换命令：先提交布局与选择，再异步补齐历史、视口与实时流。
 *
 * 只依赖显式端口，不接触宿主实例；状态提交不等待网络，数据失败只写数据错误。
 */

import { DEFAULT_KLINE_PERIOD } from '../../../data/provider/types.js'
import type { BarsSeries } from '../../../data/service/index.js'
import type { SymbolSpec } from '../../../data/symbolSpec.js'
import type { MarketSessionRegistry } from '../../../foundation/config/marketSession/marketSessionRegistry.js'
import { resolveSymbolMarketSession } from '../../../foundation/config/marketSession/resolveSymbolMarketSession.js'
import { batch } from '../../../foundation/reactivity/signal.js'
import type { ChartDataView } from '../../../foundation/types/chartView.js'
import { isTimeShareDataView } from '../../../foundation/types/chartView.js'
import { resolveChartDataView } from '../../chartModel/index.js'
import type { ChartDataManager } from '../../data/chartDataManager.js'
import type { LayoutDocument } from '../../layout/index.js'
import type { ChartStateKernel } from '../../state/chartStateKernel.js'
import type { ChartTimeNavigation } from '../../viewport/chartTimeNavigation.js'
import { readViewportSnapshot, seriesViewportKey } from '../../viewport/viewMemory/index.js'

/** 序列切换所需的端口。 */
export interface ChartMarketPorts {
  readonly kernel: ChartStateKernel
  readonly dataManager: ChartDataManager
  readonly marketSessions: MarketSessionRegistry
  readonly timeNavigation: ChartTimeNavigation
  /** 进入精确坐标前的视图记录。 */
  captureView(spec: SymbolSpec): void
  /** 清空旧模式的画布与图例。 */
  clearModeFrame(): void
  cancelDrawingSession(): void
  clearRangeSelection(): void
  stopMotion(): void
  /** 系统与绘图选择随序列身份失效。 */
  syncDrawingSelection(primary: SymbolSpec | null, previousPeriod: string | undefined): void
  unlockAxisWidth(): void
  scheduleDraw(): void
  /** 最近一次切换失败原因。 */
  setSelectionError(message: string | null): void
}

/** 时间窗口目标；`null` 表示回到最新端。 */
export type SavedViewport = { readonly fromTime: number; readonly toTime: number } | null

/** 序列切换与原子的唯一实现。 */
export class ChartMarketCommands {
  private request: AbortController | null = null

  constructor(private readonly ports: ChartMarketPorts) {}

  /** 整体替换主品种（含周期、复权与来源）。 */
  setPrimaryMarket(spec: SymbolSpec | null, options?: { date?: number }): Promise<void> {
    return this.transition(spec, options?.date)
  }

  /** 应用布局文档：导入视图记忆后按同一路径切换。 */
  applyLayout(document: LayoutDocument): Promise<void> {
    const spec =
      document.currentSymbol === undefined
        ? this.ports.kernel.dataManager.readonly.currentSpec.peek()
        : document.currentSymbol
    return this.transition(spec, undefined, document)
  }

  /** 释放进行中的切换；之后的提交会被取消。 */
  dispose(): void {
    this.request?.abort()
    this.request = null
  }

  /**
   * 切换主序列：同步提交布局与选择，随后异步补齐历史、视口和实时流。
   *
   * 返回的 Promise 只在数据准备结束时结算，数据失败不拒绝；等待它只是为了知道首屏数据
   * 是否已经到位，而不是把它当作切换成功的前置条件。
   */
  private transition(
    primary: SymbolSpec | null,
    date?: number,
    layout?: LayoutDocument,
  ): Promise<void> {
    const dataView = resolveChartDataView(primary?.period)
    // 未知 session 必须在任何状态写入之前抛错。
    if (isTimeShareDataView(dataView) && primary)
      resolveSymbolMarketSession(primary.instrument, this.ports.marketSessions)
    const prepared = this.ports.dataManager.preparePrimarySelection(primary, date)
    const saved =
      prepared.spec && !isTimeShareDataView(dataView) ? this.readSaved(prepared.spec, layout) : null
    this.request?.abort()
    const request = new AbortController()
    this.request = request
    this.ports.setSelectionError(null)
    try {
      this.commitState(prepared, dataView, layout)
    } catch (error) {
      prepared.bars?.dispose()
      if (this.request === request) this.request = null
      throw error
    }
    return this.hydrate(prepared, dataView, request, saved)
  }

  /** 状态提交：布局、选择与序列句柄一次写入，不依赖任何取数结果。 */
  private commitState(
    prepared: ReturnType<ChartDataManager['preparePrimarySelection']>,
    dataView: ChartDataView,
    layout?: LayoutDocument,
  ): void {
    const { spec: primary } = prepared
    const timeShare = isTimeShareDataView(dataView)
    const { kernel, dataManager } = this.ports
    const previous = kernel.dataManager.readonly.currentSpec.peek()

    if (kernel.mode.readonly.dataView.peek() !== dataView) this.ports.clearModeFrame()
    batch(() => {
      const sameSeries =
        previous && primary && seriesViewportKey(previous) === seriesViewportKey(primary)
      if (previous && !sameSeries) this.ports.captureView(previous)
      this.ports.cancelDrawingSession()
      this.ports.clearRangeSelection()
      this.ports.syncDrawingSelection(primary, previous?.period)
      this.ports.stopMotion()
      this.ports.unlockAxisWidth()
      if (layout) {
        kernel.viewMemory.importMap(layout.viewport ?? {})
        kernel.applyLayout(layout, dataView)
      }
      dataManager.commitPrimarySelection(prepared)
      if (!layout) kernel.actions.setDataView(dataView)
      if (primary && !timeShare)
        kernel.mode.actions.setLastBarPeriod(primary.period ?? DEFAULT_KLINE_PERIOD)
    })
    this.ports.scheduleDraw()
  }

  /**
   * 数据补齐：等待首批历史，尽力恢复视口，最后接入实时流。
   *
   * 任何失败都只写数据/选择错误，不回滚已提交的布局与选择。
   */
  private async hydrate(
    prepared: ReturnType<ChartDataManager['preparePrimarySelection']>,
    dataView: ChartDataView,
    request: AbortController,
    saved: SavedViewport,
  ): Promise<void> {
    const { spec: primary, bars } = prepared
    const timeShare = isTimeShareDataView(dataView)
    try {
      if (bars) {
        await bars.initialHistory
        if (request.signal.aborted) return
        const restored = saved ? await this.restoreViewport(bars, saved, request.signal) : false
        if (request.signal.aborted) return
        if (primary && !timeShare && !restored) this.ports.timeNavigation.reset()
        this.ports.scheduleDraw()
        bars.startLive()
        return
      }
      if (primary && !timeShare) this.ports.timeNavigation.reset()
    } catch (error) {
      if (!request.signal.aborted)
        this.ports.setSelectionError(error instanceof Error ? error.message : String(error))
    } finally {
      if (this.request === request) this.request = null
    }
  }

  /** 覆盖到保存区间的左端；覆盖不足时保持默认视口，不把取数结果当作切换失败。 */
  private async restoreViewport(
    bars: BarsSeries,
    saved: NonNullable<SavedViewport>,
    signal: AbortSignal,
  ): Promise<boolean> {
    await bars.ensureCoverageFrom(saved.fromTime)
    if (signal.aborted) return false
    const range = bars.loadedTimeRange
    if (range && range.earliestTs <= saved.fromTime && range.latestTs >= saved.toTime) {
      this.ports.timeNavigation.frame(saved.fromTime, saved.toTime)
      return true
    }
    // 有数据错误时由数据区展示；仅“历史范围不够”时补一条视口语义的原因。
    if (!bars.lastError.peek()) this.ports.setSelectionError('已保存的视口超出可用历史范围')
    return false
  }

  /** 读取保存区间：布局文档优先，其次是当前图表记忆。 */
  private readSaved(spec: SymbolSpec, layout?: LayoutDocument): SavedViewport {
    if (layout) return readViewportSnapshot(layout.viewport?.[seriesViewportKey(spec)])
    return this.ports.kernel.viewMemory.get(spec)
  }
}
