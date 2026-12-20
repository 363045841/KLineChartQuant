// @vitest-environment jsdom
/** 真实控制器：图元设置的对数轴字段可用性随轴类型命令变化，轴配置信号同步发布。 */
import 'fake-indexeddb/auto'
import { ScaleType } from '@363045841yyt/klinechart-core/config'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createCanvasGetContextMock,
  installAnimationFrameQueue,
  ResizeObserverMock,
} from '@/engine/__tests__/helpers/chartDomTestKit'
import { createMarketDataHost } from '@/data/management/context.js'
import { createDataSourceFixture } from '@/data/provider/__tests__/helpers/providerTestKit.js'
import { makeInstrument, makeSymbolSpec } from '@/engine/data/__tests__/helpers/symbolSpecFixture.js'
import { createTestBars, createTestChartController as createChartController } from './helpers/controllerTestKit.js'

/** jsdom 没有布局：给绘图区固定尺寸，与真实浏览器中 Core 读取的元素一致。 */
function stubPlotSize(width: number, height: number): () => void {
  const proto = HTMLElement.prototype
  const original = {
    clientWidth: Object.getOwnPropertyDescriptor(proto, 'clientWidth'),
    clientHeight: Object.getOwnPropertyDescriptor(proto, 'clientHeight'),
  }
  const sized = (el: HTMLElement) => el.classList.contains('klc-chart-container')
  Object.defineProperty(proto, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this) ? width : 0
    },
  })
  Object.defineProperty(proto, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this) ? height : 0
    },
  })
  return () => {
    if (original.clientWidth) Object.defineProperty(proto, 'clientWidth', original.clientWidth)
    if (original.clientHeight) Object.defineProperty(proto, 'clientHeight', original.clientHeight)
  }
}

describe('图元设置轴刷新（真实控制器）', () => {
  let restoreSize: () => void
  let frames: ReturnType<typeof installAnimationFrameQueue>
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
    frames = installAnimationFrameQueue()
    HTMLCanvasElement.prototype.getContext = createCanvasGetContextMock()
    restoreSize = stubPlotSize(800, 600)
  })
  afterEach(() => {
    restoreSize()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('线性轴切到对数轴后，仅对数轴字段由禁用变为可用，同时发布轴配置信号', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const market = createMarketDataHost()
    // 价格范围远离 0，轴在对数配置下才会实际按对数投影。
    const bars = createTestBars(20).map((bar) => ({
      ...bar,
      open: bar.open + 100,
      high: bar.high + 100,
      low: bar.low + 100,
      close: bar.close + 100,
    }))
    market.registerDataSource(createDataSourceFixture(bars, false).source)
    const ctrl = await createChartController({ container: host, market })
    try {
      await ctrl.setPrimaryMarket(
        makeSymbolSpec({
          instrument: makeInstrument({
            id: 'A',
            symbol: 'A',
            source: 'test',
            exchange: 'TEST',
            marketModelId: 'CN',
            capabilities: { bars: { periods: ['D', '1'], adjustments: ['none'] } },
          }),
          period: 'D',
          adjust: 'none',
        }),
      )
      await vi.waitFor(() => expect(ctrl.getData().length).toBe(20))
      // 手动提交一帧，使可见区价格范围与轴投影进入运行时状态。
      await vi.waitFor(() => {
        frames.flush()
        expect(ctrl.paneGeometry.peek().length).toBeGreaterThan(0)
      })
      await vi.waitFor(() => expect(ctrl.getPaneInfo(ctrl.pricePaneId.peek())?.isLogAxis).toBe(false))
      const paneId = ctrl.pricePaneId.peek()
      const drawing = ctrl.createDrawing({
        kind: 'fib-retracement',
        paneId,
        anchors: [
          { timestamp: 1_000, price: 100 },
          { timestamp: 2_000, price: 200 },
        ],
        style: { stroke: '#2962ff' },
      })
      const logField = () =>
        ctrl.getDrawingSettings([drawing.id]).schema.fields.find((field) => field.path === 'params.logScale')
      expect(logField()?.disabled).toBe(true)
      const axisId = Object.keys(ctrl.axisConfigs.peek())[0]
      if (axisId === undefined) throw new Error('缺少价格轴配置')
      ctrl.axes.setScaleType(axisId, ScaleType.Log)
      expect(ctrl.axisConfigs.peek()[axisId]?.scale.type).toBe(ScaleType.Log)
      expect(logField()?.disabled).toBeUndefined()
      ctrl.axes.setScaleType(axisId, ScaleType.Linear)
      expect(logField()?.disabled).toBe(true)
    } finally {
      ctrl.dispose()
    }
  })
})
