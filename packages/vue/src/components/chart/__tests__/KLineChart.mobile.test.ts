/** 移动端底部菜单接入：非桌面设备渲染图标底栏并收起旧左侧工具栏。 */
import { systemClock } from '@363045841yyt/klinechart-core'
import {
  createDefinitionRegistry,
  createMarketRuntime,
} from '@363045841yyt/klinechart-core'
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import KLineChart from '@vue-src/components/chart/KLineChart.vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const device = vi.hoisted(() => ({
  deviceType: 'mobile' as 'mobile' | 'tablet' | 'desktop',
}))

vi.mock('@vue-src/composables/useDeviceEnvironment.js', async () => {
  const { computed } = await import('vue')
  return {
    useDeviceEnvironment: () =>
      computed(() => ({
        deviceType: device.deviceType,
        isCoarsePointer: device.deviceType !== 'desktop',
        resolved: true,
      })),
  }
})

describe('KLineChart mobile dock', () => {
  let runtime: ReturnType<typeof createMarketRuntime>

  beforeEach(() => {
    device.deviceType = 'mobile'
    runtime = createMarketRuntime({
      clock: systemClock,
      market: createMarketDataHost(),
      definitions: createDefinitionRegistry(),
    })
  })

  afterEach(() => {
    device.deviceType = 'desktop'
    runtime.dispose()
  })

  it.each([
    {
      deviceType: 'mobile' as const,
      hasDock: true,
      hasLeftToolbar: false,
      hasOldTopToolbar: false,
      hasMobileTopbar: true,
    },
    {
      deviceType: 'desktop' as const,
      hasDock: false,
      hasLeftToolbar: true,
      hasOldTopToolbar: true,
      hasMobileTopbar: false,
    },
  ])(
    'renders chrome based on device type: $deviceType',
    async ({
      deviceType,
      hasDock,
      hasLeftToolbar,
      hasOldTopToolbar,
      hasMobileTopbar,
    }) => {
      device.deviceType = deviceType
      const html = await renderToString(createSSRApp(KLineChart, { runtime }))
      expect(html.includes('mobile-menu__dock')).toBe(hasDock)
      expect(html.includes('left-toolbar')).toBe(hasLeftToolbar)
      expect(html.includes('class="top-toolbar"')).toBe(hasOldTopToolbar)
      expect(html.includes('mobile-top-toolbar')).toBe(hasMobileTopbar)
      expect(html.includes('chart-wrapper--flush')).toBe(hasMobileTopbar)
      expect(html.includes('range-presets')).toBe(!hasMobileTopbar)
    },
  )
})
