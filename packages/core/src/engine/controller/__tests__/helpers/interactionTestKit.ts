// InteractionController 测试设施：图表替身与交互内核替身的单一事实来源。
// 由 interaction.dpr.test.ts / interaction.future.test.ts 共享，替身结构变更只需改这里。

import { SCALE_X_STRATEGIES } from '@/engine/scale'
import { createInteractionState } from '@/engine/state/interactionState'
import { createEmptyChartAxisLayout } from '@/engine/axisLayout/impl/chartAxisLayout'
import { createPaneState } from '@/engine/state/paneState'
import { KLINE_GAP_RATIOS } from '@/foundation/config/chartSettings'
import { createSignal } from '@/foundation/reactivity/signal'
import { type ChartDataView, ChartDataViewId } from '@/foundation/types/chartView'
import type { ChartSeriesDatum, KLineData, TimeShareData } from '@/foundation/types/price'
import { ASHARE_MARKET_SESSION } from '@/foundation/utils/timeShareAxisLabels'

/** 交互内核替身：直接复用生产实现，测试不再手抄 snapshot 字段。 */
export function createMockInteractionState() {
  return createInteractionState({
    visibleRange$: createSignal({ start: 0, end: 0 }),
    scroll$: createSignal(0),
    dpr$: createSignal(1),
    scheduleDraw: () => {},
  })
}

/** 交互测试用恒价 K 线 OHLC：kit 的 yAxis 替身为恒等映射，价格须落在窄区间才能命中 candle。 */
const INTERACTION_BAR = { open: 10, high: 12, low: 8, close: 11 } as const

/**
 * 构造交互测试用的恒价 K 线序列。
 * @param length K 线根数。
 * @param volumeStep 成交量步长（0 表示全部 1000）。
 * @returns 仅时间戳与成交量随索引变化的 K 线数组。
 */
export function createInteractionBars(length: number, volumeStep = 0): KLineData[] {
  return Array.from({ length }, (_, i) => ({
    timestamp: 20260101 + i,
    ...INTERACTION_BAR,
    volume: 1000 + i * volumeStep,
  }))
}

/**
 * 构造交互测试用分时点：09:30 起每分钟一个，slot 索引与数组下标一致。
 * @param length 数据点数量（不得超过上午交易时段分钟数）。
 */
export function createInteractionTimeShare(length: number): TimeShareData[] {
  const marketOpenUtc = Date.UTC(2026, 0, 5, 1, 30)
  return Array.from({ length }, (_, i) => ({
    timestamp: marketOpenUtc + i * 60_000,
    price: 10,
    average: 10,
    volume: 1,
  }))
}

/** InteractionController 依赖的 Chart 表面替身；测试只声明与默认值不同的差异项。 */
export function createChartStub(args: {
  dpr: number
  plotWidth: number
  plotHeight: number
  /** 逻辑滚动偏移：getViewport().scrollLeft 与 kernel.viewport.readonly.domScroll/scrollLeftLogical.peek() 同源。 */
  scrollLeft?: number
  /** 内部序列数据；省略时使用 2 根默认 K 线。 */
  data?: ReadonlyArray<ChartSeriesDatum>
  paneByY?: Array<{
    id: string
    top: number
    height: number
    candleHitTest: boolean
  }>
  dataView?: ChartDataView
  tooltipPosition?: 'adaptive'
  /** DOM 坐标为参数的滚动 spy；无论是否提供，kit 内部逻辑滚动量都会同步更新。 */
  scrollTo?: (value: number) => boolean
  scheduleDraw?: () => void
  /** 价格轴横向平移结果；默认不移动，交互用例只声明自己关心的差异项。 */
  panPane?: (paneId: string, deltaY: number) => boolean
  /** 价格轴缩放手势 spy；默认不记录。 */
  zoomAxis?: (axisId: string, deltaY: number, anchorY?: number) => void
}) {
  const container = document.createElement('div') as HTMLDivElement
  Object.defineProperty(container, 'scrollLeft', { configurable: true, writable: true, value: 0 })
  Object.defineProperty(container, 'clientWidth', { configurable: true, value: 320 })
  Object.defineProperty(container, 'clientHeight', { configurable: true, value: 200 })
  Object.defineProperty(container, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ left: 0, top: 0, width: 320, height: 200 }),
  })
  container.setPointerCapture = () => undefined
  container.hasPointerCapture = () => false
  container.releasePointerCapture = () => undefined

  const view = args.dataView ?? ChartDataViewId.KLine
  const data: ReadonlyArray<ChartSeriesDatum> = args.data ?? createInteractionBars(2, 200)
  let scrollLeft = args.scrollLeft ?? 0

  const paneDefs = args.paneByY ?? [{ id: 'main', top: 0, height: 160, candleHitTest: true }]
  const paneState = createPaneState(24)
  paneState.actions.setGeometry(
    paneDefs.map((pane) => ({
      id: pane.id,
      top: pane.top,
      height: pane.height,
      leftAxisWidth: 0,
      rightAxisWidth: 0,
      axisColumns: [],
    })),
    createEmptyChartAxisLayout(24),
  )
  const axisFor = (paneDef: (typeof paneDefs)[number]) => ({
    yToPrice: (y: number) => y,
    priceToY: (p: number) => p,
    getContentTop: () => 0,
    getContentBottom: () => paneDef.height,
    getContentHeight: () => paneDef.height,
  })
  const paneRenderers = paneDefs.map((paneDef) => {
    const axis = axisFor(paneDef)
    return {
      getPane: () => ({
        id: paneDef.id,
        top: paneDef.top,
        height: paneDef.height,
        hasAxes: true,
        primaryAxisId: paneDef.id,
        axes: [{ axisId: paneDef.id, yAxis: axis }],
        axis: (_axisId: string) => axis,
        capabilities: {
          supportsPriceTranslate: true,
        },
      }),
    }
  })

  const rightAxisLayer = document.createElement('div') as HTMLDivElement
  const leftAxisLayer = document.createElement('div') as HTMLDivElement
  // 与生产同源：快照由当前视图策略按 dpr 派生，测试只改 view / data / scroll 输入。
  const viewSnapshot = () =>
    SCALE_X_STRATEGIES[view].project({
      view,
      width: args.plotWidth,
      dpr: args.dpr,
      kWidth: 7 / args.dpr,
      kGapRatio: KLINE_GAP_RATIOS.standard,
      sessionSlotWidth: null,
      data,
      dataLength: data.length,
      marketSession: ASHARE_MARKET_SESSION,
      timeShareRange: null,
      scroll: scrollLeft,
    })

  const chart = {
    getDom: () => ({ container, leftAxisLayer, rightAxisLayer }),
    getViewport: () => ({
      viewWidth: 320,
      viewHeight: 200,
      plotWidth: args.plotWidth,
      plotHeight: args.plotHeight,
      scrollLeft,
      dpr: args.dpr,
    }),
    getCurrentDpr: () => args.dpr,
    finishNavigation: () => undefined,
    panTo: (value: number) => {
      const bounds = viewSnapshot().scrollBounds
      const next = Math.max(bounds.min, Math.min(bounds.max, value))
      const changed = scrollLeft !== next
      scrollLeft = next
      if (args.scrollTo) args.scrollTo(next)
      if (changed) args.scheduleDraw?.()
      return changed
    },
    kernel: {
      pane: paneState,
      viewport: {
        readonly: {
          scroll: { peek: () => scrollLeft },
          domScroll: { peek: () => scrollLeft },
          slotGrid: { peek: () => viewSnapshot().grid },
          viewSnapshot: { peek: viewSnapshot },
          maxScrollLeft: { peek: () => 1_000 },
        },
      },
      settings: {
        readonly: {
          settings: { peek: () => ({ tooltipPosition: args.tooltipPosition }) },
        },
      },
      mode: {
        readonly: {
          dataView: { peek: () => view },
          interactionCapabilities: {
            peek: () => SCALE_X_STRATEGIES[view].capabilities,
          },
        },
      },
    },
    getPaneRenderers: () => paneRenderers,
    axes: {
      bindingFor: () => {
        const pane = paneDefs.find((item) => item.candleHitTest)
        if (!pane) throw new Error('测试未声明行情对象所在窗口')
        return { objectId: 'plugin:candle', paneId: pane.id, axisId: 'object:plugin:candle' }
      },
      get: () => paneRenderers[0]!.getPane().axis(''),
      list: () => paneDefs.map((pane) => ({ objectId: pane.id, paneId: pane.id, axisId: pane.id })),
      hitTest: (paneId: string) => paneId,
      panPane: (paneId: string, deltaY: number) => chart.panPane(paneId, deltaY),
      zoomAxis: (axisId: string, deltaY: number, anchorY?: number) =>
        chart.zoomAxis(axisId, deltaY, anchorY),
      scale: (axisId: string, deltaY: number, anchorY?: number) =>
        chart.scalePrice(axisId, deltaY, anchorY),
      translate: (axisId: string, deltaY: number) => chart.translatePrice(axisId, deltaY),
    },
    getData: () => data,
    getRenderData: () => data,
    getInternalData: () => data,
    currentPeriod: 'D',
    handlePinchZoom: () => undefined,
    translatePrice: (_axisId: string, _deltaY: number) => undefined,
    updateDrawingHover: () => undefined,
    clearDrawingHover: () => undefined,
    scheduleDraw: args.scheduleDraw ?? (() => undefined),
    panes: { beginBoundaryResize: () => null },
    panPane: args.panPane ?? (() => false),
    zoomAxis: args.zoomAxis ?? (() => undefined),
    scalePrice: (_axisId: string, _deltaY: number, _anchorY?: number) => undefined,
  }

  return chart
}
