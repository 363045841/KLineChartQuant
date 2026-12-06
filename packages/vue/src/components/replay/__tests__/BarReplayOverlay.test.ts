/**
 * BarReplayOverlay 组件契约测试：验证选点态切入、快捷切点、单步推进、倍速轮换与退出重置。
 */
import type { KLineData } from '@363045841yyt/klinechart-core'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { mount } from '@vue/test-utils'
import { resetTooltipGroup } from '@vue-src/composables/ui/useTooltip.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import BarReplayOverlay, { type BarReplayController } from '../BarReplayOverlay.vue'

/** 构造一段稳定的测试 K 线序列。 */
function makeBars(count: number): ReadonlyArray<KLineData> {
  const start = Date.UTC(2026, 0, 1)
  return Array.from({ length: count }, (_, idx) => ({
    timestamp: start + idx * 86_400_000,
    open: 100 + idx,
    high: 105 + idx,
    low: 95 + idx,
    close: 102 + idx,
    volume: 1000,
  }))
}

/** 构造满足 BarReplayController 窄契约的真实信号控制器替身。 */
function createReplayTestController(raw: ReadonlyArray<KLineData>): {
  controller: BarReplayController
  replayCutoff: ReturnType<typeof createSignal<number | null>>
} {
  const replayCutoff = createSignal<number | null>(null)
  const data = createSignal<ReadonlyArray<KLineData>>(raw)

  function syncSliced(ts: number | null): void {
    replayCutoff.set(ts)
    data.set(ts === null ? raw : raw.filter((bar) => bar.timestamp <= ts))
  }

  const controller: BarReplayController = {
    replayCutoff,
    data,
    getRawData: () => raw,
    setReplayCutoff: (ts) => syncSliced(ts),
    stepReplay: (step = 1) => {
      const current = replayCutoff.peek()
      if (current === null) return null
      const idx = raw.findIndex((bar) => bar.timestamp >= current)
      const nextIdx = Math.max(0, Math.min(raw.length - 1, idx + step))
      const nextTs = raw[nextIdx]!.timestamp
      syncSliced(nextTs)
      return nextTs
    },
    useRenderer: vi.fn(),
    removeRenderer: vi.fn(),
  }
  return { controller, replayCutoff }
}

afterEach(() => {
  resetTooltipGroup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('BarReplayOverlay', () => {
  it('开启后进入选点态，选择半程切点后支持单步推进、倍速切换与退出恢复实时', async () => {
    const raw = makeBars(10)
    const { controller, replayCutoff } = createReplayTestController(raw)
    const wrapper = mount(BarReplayOverlay, {
      props: {
        controller,
        active: true,
      },
    })

    expect(wrapper.find('[aria-label="点击任意历史 K 线设定回放起点"]').exists()).toBe(true)

    // 点击 50% 切点：10 根 K 线切到索引 6（共展示 7/10）
    await wrapper.get('[aria-label="半程切点"]').trigger('click')
    await nextTick()
    expect(replayCutoff.peek()).toBe(raw[6]!.timestamp)
    expect(wrapper.text()).toContain('7/10')

    // 单步推进一根
    await wrapper.get('[aria-label="下一根 K 线"]').trigger('click')
    await nextTick()
    expect(replayCutoff.peek()).toBe(raw[7]!.timestamp)
    expect(wrapper.text()).toContain('8/10')

    // 切换倍速
    const speedBtn = wrapper.get('[aria-label="切换回放倍速"]')
    expect(speedBtn.text()).toBe('1x')
    await speedBtn.trigger('click')
    expect(speedBtn.text()).toBe('2x')

    // 退出历史回放：清除截断点并通知父级收起
    await wrapper.get('[aria-label="退出历史回放"]').trigger('click')
    await nextTick()
    expect(replayCutoff.peek()).toBeNull()
    expect(wrapper.emitted('update:active')?.at(-1)).toEqual([false])
  })
})
