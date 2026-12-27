<!-- 右下角“回到最新”按钮：Core 判断最新端是否离屏，桌面端叠加指针接近显现，移动端只按 Core 状态显示。 -->
<template>
  <div
    ref="anchorRef"
    class="chart-scroll-latest"
    :class="{ 'is-visible': visible }"
    @pointerdown.stop
    @dblclick.stop
  >
    <ChartCommandButton v-if="visible" command="view.scrollToLatest" />
  </div>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import { computed, ref, toRef, watch } from 'vue'
  import ChartCommandButton from '../commands/ChartCommandButton.vue'

  /** 回到最新按钮只消费 Core 的最新端可见性信号。 */
  type ScrollToLatestController = Pick<ChartController, 'canScrollToLatest'>

  /** 指针距按钮中心的显现半径，与桌面端图表浮层的接近显隐一致。 */
  const PROXIMITY_RADIUS_PX = 120

  const props = withDefaults(
    defineProps<{
      controller: ScrollToLatestController | null
      /** 图表主区域的宿主元素，承接指针接近检测。 */
      host: HTMLElement | null
      /** 图表交互门 busy：拖拽、绘图或区间选择期间隐藏并退出命中。 */
      busy?: boolean
      /** 桌面端需要指针靠近才显示；移动端没有悬停光标，只按 Core 状态显示。 */
      pointerReveal?: boolean
    }>(),
    { busy: false, pointerReveal: false },
  )

  const anchorRef = ref<HTMLElement | null>(null)
  const near = ref(false)

  /** 最新端离屏状态唯一来自 Core，Vue 不再自行比较可见区间。 */
  const canScrollToLatest = useControllerSignal(
    toRef(props, 'controller'),
    (controller) => controller.canScrollToLatest,
    () => false,
  )

  /** 显隐只由 Core 状态、交互门与桌面指针接近合成，不保存第二份可见性状态。 */
  const visible = computed(
    () => canScrollToLatest.value && !props.busy && (!props.pointerReveal || near.value),
  )

  /** 指针接近锚点时更新显现态；按真实几何计算，不复制按钮定位常量。 */
  function onPointerMove(event: PointerEvent): void {
    if (!props.pointerReveal) return
    const anchor = anchorRef.value
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const dx = event.clientX - (rect.left + rect.width / 2)
    const dy = event.clientY - (rect.top + rect.height / 2)
    near.value = Math.hypot(dx, dy) <= PROXIMITY_RADIUS_PX
  }

  /** 指针离开图表主区域即收起接近态。 */
  function onPointerLeave(): void {
    near.value = false
  }

  watch(
    () => props.host,
    (host, _previous, onCleanup) => {
      near.value = false
      if (!host) return
      host.addEventListener('pointermove', onPointerMove)
      host.addEventListener('pointerleave', onPointerLeave)
      onCleanup(() => {
        host.removeEventListener('pointermove', onPointerMove)
        host.removeEventListener('pointerleave', onPointerLeave)
      })
    },
    { immediate: true },
  )

  watch(
    () => props.pointerReveal,
    (enabled) => {
      if (!enabled) near.value = false
    },
  )
</script>

<style scoped>
  .chart-scroll-latest {
    --chart-command-button-size: 26px;
    position: absolute;
    right: calc(var(--chart-plot-right, 0px) + var(--klc-space-12));
    bottom: calc(var(--chart-plot-bottom, 0px) + var(--klc-space-12));
    z-index: 29;
    inline-size: var(--chart-command-button-size);
    block-size: var(--chart-command-button-size);
    pointer-events: none;
  }

  .chart-scroll-latest :deep(.chart-command-button) {
    pointer-events: auto;
    opacity: 0.85;
    transition: opacity var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .chart-scroll-latest :deep(.chart-command-button:hover:not(:disabled)),
  .chart-scroll-latest :deep(.chart-command-button:focus-visible) {
    opacity: 1;
  }
</style>
