<!--
  Canvas 浮动工具栏容器：只提供外壳、滚动与拖拽入口。
  按钮外观由 toolbar-button.css 的 .toolbar-btn 提供，消费方不再依赖穿透样式。
-->
<template>
  <div class="canvas-toolbar" @pointerdown.stop @pointermove.stop @pointerup.stop>
    <button
      v-if="draggable"
      type="button"
      class="canvas-toolbar__grip"
      :class="{ 'is-dragging': isDragging }"
      aria-label="拖动工具栏"
      title="拖动工具栏"
      @pointerdown.stop.prevent="startDrag"
    >
      <span v-for="dot in GRIP_DOTS" :key="dot" class="canvas-toolbar__grip-dot" />
    </button>
    <div class="canvas-toolbar__content">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, inject } from 'vue'
  import './toolbar-button.css'
  import { CANVAS_TOOLBAR_DRAG_KEY } from './useCanvasToolbarDrag'

  const GRIP_DOTS = 6
  const drag = inject(CANVAS_TOOLBAR_DRAG_KEY, null)
  const draggable = drag !== null
  const isDragging = computed(() => drag?.dragging.value ?? false)

  /** 手柄只唤起 stack 的拖拽会话；坐标与夹紧都由 CanvasToolbarStack 负责。 */
  function startDrag(event: PointerEvent): void {
    drag?.startDrag(event)
  }
</script>

<style scoped>
  .canvas-toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: color-mix(in srgb, var(--klc-color-ui-surface) 92%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 8px;
    box-shadow:
      0 2px 8px rgba(0, 0, 0, 0.08),
      0 1px 2px rgba(0, 0, 0, 0.04);
    user-select: none;
    pointer-events: auto;
  }

  .canvas-toolbar__content {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 4px;
    min-width: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .canvas-toolbar__content::-webkit-scrollbar {
    display: none;
  }

  .canvas-toolbar__grip {
    display: grid;
    flex: 0 0 auto;
    grid-template-columns: repeat(2, 2px);
    gap: 3px;
    place-content: center;
    width: 16px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: grab;
    touch-action: none;
    transition: color 0.15s ease;
  }

  .canvas-toolbar__grip.is-dragging {
    cursor: grabbing;
    color: var(--klc-color-ui-text);
  }

  .canvas-toolbar__grip-dot {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: currentColor;
  }
</style>
