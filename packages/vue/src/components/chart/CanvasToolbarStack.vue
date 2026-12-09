<template>
  <div
    ref="stackRef"
    class="canvas-toolbar-stack"
    :style="dragStyle"
    @pointerdown.stop
    @pointermove.stop="drag($event)"
    @pointerup.stop="stopDrag($event)"
    @pointercancel.stop="stopDrag($event)"
    @lostpointercapture.stop="stopDrag()"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
  import { provide, ref } from 'vue'
  import { CANVAS_TOOLBAR_DRAG_KEY, useCanvasToolbarDrag } from './useCanvasToolbarDrag'

  const stackRef = ref<HTMLElement | null>(null)
  const { dragStyle, dragging, startDrag, drag, stopDrag } = useCanvasToolbarDrag(stackRef)
  provide(CANVAS_TOOLBAR_DRAG_KEY, { dragStyle, dragging, startDrag, drag, stopDrag })
</script>

<style scoped>
  .canvas-toolbar-stack {
    position: absolute;
    left: 50%;
    top: 10px;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    z-index: 100;
    pointer-events: none;
    max-width: calc(100% - 20px);
  }

  @media (max-width: 768px) {
    .canvas-toolbar-stack {
      max-width: 90%;
    }
  }
</style>
