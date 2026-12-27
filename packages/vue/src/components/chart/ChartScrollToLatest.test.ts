/** 回到最新按钮：显隐来自 Core 最新端离屏状态，桌面叠加指针接近，执行走命令注册表。 */
import type { CommandRegistry } from '@363045841yyt/klinechart-core'
import { mount } from '@vue/test-utils'
import { createChartCommandController } from '@vue-src/composables/commands/__tests__/chartCommandController.js'
import { createChartCommands } from '@vue-src/composables/commands/chartCommands.js'
import {
  bindChartCommandScope,
  provideChartCommands,
} from '@vue-src/composables/commands/useCommands.js'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import ChartScrollToLatest from './ChartScrollToLatest.vue'

function mountScrollToLatest(options: { pointerReveal?: boolean; busy?: boolean } = {}) {
  const controller = createChartCommandController()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const busy = ref(options.busy ?? false)
  let registry!: CommandRegistry
  const Host = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      registry = provideChartCommands()
      bindChartCommandScope(registry, root)
      registry.register(
        createChartCommands({
          controller: () => controller,
          openPalette: vi.fn(),
          toggleFullscreen: vi.fn(),
          fullscreenSupported: () => true,
          openSettings: vi.fn(),
          screenshot: vi.fn(),
        }),
      )
      return () =>
        h('div', { ref: root }, [
          h(ChartScrollToLatest, {
            controller,
            host,
            busy: busy.value,
            pointerReveal: options.pointerReveal ?? false,
          }),
        ])
    },
  })
  const wrapper = mount(Host, { attachTo: document.body })
  onTestFinished(() => {
    wrapper.unmount()
    host.remove()
  })
  return { wrapper, controller, host, busy }
}

/** 当前渲染出的回到最新命令按钮。 */
function latestButton(wrapper: ReturnType<typeof mountScrollToLatest>['wrapper']) {
  return wrapper.find('[data-command="view.scrollToLatest"]')
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('shows only while latest is off-screen and executes scrollToLatest', async () => {
  const { wrapper, controller } = mountScrollToLatest()
  expect(latestButton(wrapper).exists()).toBe(false)

  controller.canScrollToLatest.set(true)
  await nextTick()
  const button = latestButton(wrapper)
  expect(button.exists()).toBe(true)

  const scrollToRight = vi.spyOn(controller, 'scrollToRight')
  await button.trigger('click')
  expect(scrollToRight).toHaveBeenCalledOnce()

  controller.canScrollToLatest.set(false)
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(false)
})

it('reveals on pointer proximity on desktop and hides while busy or leaving', async () => {
  const { wrapper, controller, host, busy } = mountScrollToLatest({ pointerReveal: true })
  controller.canScrollToLatest.set(true)
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(false)

  const anchor = wrapper.get('.chart-scroll-latest').element as HTMLElement
  vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 26, 26))
  host.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 300, bubbles: true }))
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(false)

  host.dispatchEvent(new PointerEvent('pointermove', { clientX: 120, clientY: 120, bubbles: true }))
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(true)

  busy.value = true
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(false)

  busy.value = false
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(true)

  host.dispatchEvent(new PointerEvent('pointerleave'))
  await nextTick()
  expect(latestButton(wrapper).exists()).toBe(false)
})
