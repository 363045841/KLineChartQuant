<!--
  原生滚动区域与覆盖式滑块：隐藏原生滚动条，避免挤占内容宽度。
  内容层不加横向留白（hover 背景才不会被裁进留白里）；弹窗内的列表行自己消费
  --base-modal-content-inset，弹窗外保持贴边。
-->
<template>
  <div class="overlay-scroll-area">
    <div
      ref="viewport"
      class="overlay-scroll-area__viewport"
      :tabindex="focusLabel ? 0 : undefined"
      :role="focusLabel ? 'group' : undefined"
      :aria-label="focusLabel || undefined"
      @scroll.passive="onScroll(); emit('scroll', $event)"
    >
      <div ref="content" class="overlay-scroll-area__content"><slot /></div>
    </div>
    <div class="overlay-scroll-area__rail" aria-hidden="true">
      <div
        class="overlay-scroll-area__thumb"
        :class="{ visible }"
        :style="thumbStyle"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerEnd"
        @pointercancel="onPointerEnd"
        @lostpointercapture="onPointerEnd"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useOverlayScrollbar } from '@vue-src/composables/ui/useOverlayScrollbar.js'
  import { useTemplateRef } from 'vue'

  const viewport = useTemplateRef<HTMLElement>('viewport')
  const content = useTemplateRef<HTMLElement>('content')
  const props = withDefaults(
    defineProps<{
      /** 可聚焦滚动区域的可访问名称；提供时真正滚动的视口可被键盘聚焦。 */
      focusLabel?: string
    }>(),
    { focusLabel: '' },
  )
  const emit = defineEmits<{ scroll: [event: Event] }>()
  // 消费方可跟随输出滚动；滚动位置仍由内部原生 viewport 唯一持有。
  defineExpose({ viewport })
  const { visible, thumbStyle, onScroll, onPointerDown, onPointerMove, onPointerEnd } =
    useOverlayScrollbar(viewport, content)
</script>

<style scoped>
  .overlay-scroll-area {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  /* 视口填满被约束的滚动区：父级有确定高度或只给出 max-height 时都能正确收缩滚动。 */
  .overlay-scroll-area__viewport {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: none;
    scrollbar-gutter: auto;
  }

  .overlay-scroll-area__viewport::-webkit-scrollbar {
    display: none;
    width: 0;
  }

  .overlay-scroll-area__content {
    display: flow-root;
    min-block-size: 100%;
  }

  .overlay-scroll-area__rail {
    position: absolute;
    inset: 0 0 0 auto;
    width: var(--klc-space-8, 8px);
    pointer-events: none;
  }

  .overlay-scroll-area__thumb {
    width: var(--klc-space-4, 4px);
    margin: 0 auto;
    border-radius: var(--klc-radius-xs, 4px);
    background: var(--klc-color-ui-muted);
    opacity: 0;
    transition: opacity var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
    pointer-events: none;
    touch-action: none;
    user-select: none;
  }

  .overlay-scroll-area__thumb.visible {
    opacity: 0.65;
    pointer-events: auto;
  }
</style>
