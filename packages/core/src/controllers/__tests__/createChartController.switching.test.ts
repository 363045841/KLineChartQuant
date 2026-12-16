// @vitest-environment jsdom
/**
 * `switching` 契约：主序列切换从提交选择到首屏历史就绪期间为 true，
 * 数据就绪或失败结算后回落，宿主据此派生加载态而不再维护镜像状态。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMarketDataHost } from '@/data/management/context.js'
import { createDataSourceFixture } from '@/data/provider/__tests__/helpers/providerTestKit.js'
import {
  createCanvasGetContextMock,
  ResizeObserverMock,
  stubAnimationFrame,
} from '@/engine/__tests__/helpers/chartDomTestKit'
import { makeInstrument, makeSymbolSpec } from '@/engine/data/__tests__/helpers/symbolSpecFixture.js'
import { createTestBars, createTestChartController } from './helpers/controllerTestKit'

/** 构造与 fixture 品种一致、可被 `test` 源路由的 D 周期选择。 */
function makeDailySpec() {
  return makeSymbolSpec({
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
  })
}

describe('createChartController switching signal', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
    stubAnimationFrame()
    HTMLCanvasElement.prototype.getContext = createCanvasGetContextMock()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('首屏历史就绪前保持 switching，结算后回落并发布数据', async () => {
    const container = document.createElement('div')
    Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true })
    Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true })
    document.body.appendChild(container)

    const market = createMarketDataHost()
    const fixture = createDataSourceFixture(createTestBars(5))
    let releaseHistory!: () => void
    const historyGate = new Promise<void>((resolve) => {
      releaseHistory = resolve
    })
    market.registerDataSource({
      ...fixture.source,
      bars: {
        async fetch(request) {
          await historyGate
          return fixture.source.bars.fetch(request)
        },
      },
    })

    const ctrl = await createTestChartController({ container, market })
    try {
      expect(ctrl.switching.peek()).toBe(false)

      const pending = ctrl.setPrimaryMarket(makeDailySpec())
      expect(ctrl.switching.peek()).toBe(true)

      releaseHistory()
      await pending
      expect(ctrl.switching.peek()).toBe(false)
      expect(ctrl.data.peek()).toHaveLength(5)
    } finally {
      ctrl.dispose()
      container.remove()
    }
  })

  it('首屏历史失败时同样结算 switching，错误由 dataError 呈现', async () => {
    const container = document.createElement('div')
    Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true })
    Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true })
    document.body.appendChild(container)

    const market = createMarketDataHost()
    const fixture = createDataSourceFixture(createTestBars(3))
    market.registerDataSource({
      ...fixture.source,
      bars: {
        async fetch() {
          throw new Error('history unavailable')
        },
      },
    })

    const ctrl = await createTestChartController({ container, market })
    try {
      const pending = ctrl.setPrimaryMarket(makeDailySpec())
      expect(ctrl.switching.peek()).toBe(true)

      await pending
      expect(ctrl.switching.peek()).toBe(false)
      expect(ctrl.dataError.peek()).toContain('history unavailable')
    } finally {
      ctrl.dispose()
      container.remove()
    }
  })
})
