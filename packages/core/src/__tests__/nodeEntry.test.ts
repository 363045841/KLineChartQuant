/**
 * Node 能力边界：没有 DOM 类型的环境里装配行情运行时与警报服务。
 *
 * 本文件用 import 图表 `tsconfig.node.json` 的 `lib: ["ESNext"]` 校验；
 * 任何误引 DOM 符号都会让这里的类型检查失败。
 */
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  createAlertRuntime,
  createDefinitionRegistry,
  createMarketDataHost,
  createMarketRuntime,
  createMemoryAlertStore,
  systemClock,
} from '../node.js'

describe('core/node entry', () => {
  it('assembles the runtime and alert service without browser globals', async () => {
    expect(typeof document).toBe('undefined')
    const market = createMarketDataHost()
    const definitions = createDefinitionRegistry()
    const runtime = createMarketRuntime({ market, definitions, clock: systemClock })
    const onError = vi.fn()
    const alerts = await createAlertRuntime({
      runtime,
      store: createMemoryAlertStore({ maxLogs: 1000 }),
      onError,
    })
    try {
      expect(alerts.rules.peek()).toEqual([])
      expect(alerts.triggers.peek()).toEqual([])
      expect(runtime.data).toBeDefined()
      expect(typeof document).toBe('undefined')
    } finally {
      await alerts.dispose()
      runtime.dispose()
      market.dispose()
    }
  })
})
