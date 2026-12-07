<!--
  标签点击打开参数，垂直移动超过阈值时拖动参考线。
-->
<template>
  <div
    ref="overlay"
    class="alert-lines"
    @pointermove="updateGesture"
    @pointerup="updateGesture"
    @pointercancel="cancelGesture"
    @lostpointercapture="cancelGesture"
    @dblclick.stop
  >
    <div
      v-for="line in lines"
      :key="line.key"
      class="alert-lines__row"
      :style="{ top: `${line.top}px` }"
    >
      <span class="alert-lines__dash" aria-hidden="true"></span>

      <span class="alert-lines__chip" @pointerdown.stop>
        <button
          type="button"
          class="alert-lines__trigger"
          :class="{ 'alert-lines__trigger--draggable': line.draggable }"
          :disabled="!line.editable && !line.draggable"
          :aria-haspopup="line.editable ? 'dialog' : undefined"
          :aria-label="line.editable ? `编辑警报参数 ${line.priceText} ${line.condition}` : undefined"
          @pointerdown="startGesture($event, line)"
          @click.stop="activate($event, line)"
        >
          <IconTablerBell class="alert-lines__icon" aria-hidden="true" />
          {{ line.priceText }}
          <span v-if="line.condition" class="alert-lines__condition">{{ line.condition }}</span>
        </button>
        <BaseIconButton
          class="alert-lines__close"
          size="xs"
          :label="`关闭警报 ${line.priceText} ${line.condition}`"
          @click.stop="emit('disable', line.ruleId)"
        >
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { AlertRuleId } from '@363045841yyt/klinechart-core/controllers'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import type { ChartAlertLine } from '@vue-src/composables/alerts/useChartAlerts.js'
  import { IconBell as IconTablerBell, IconX as IconTablerX } from '@vue-src/icons/index.js'
  import { useTemplateRef } from 'vue'

  defineProps<{ lines: readonly ChartAlertLine[] }>()
  const emit = defineEmits<{
    disable: [id: AlertRuleId]
    edit: [id: AlertRuleId]
    dragStart: [key: string, overlay: HTMLElement]
    dragMove: [deltaY: number]
    dragEnd: [deltaY?: number]
  }>()
  const overlay = useTemplateRef<HTMLElement>('overlay')

  const DRAG_THRESHOLD = 4
  let gesture:
    | {
        readonly start: PointerEvent
        readonly line: ChartAlertLine
        phase: 'click' | 'moved' | 'dragging'
      }
    | undefined

  /** 由图层捕获指针，参考线移出可见区后仍能结束手势。 */
  function startGesture(event: PointerEvent, line: ChartAlertLine): void {
    if (gesture || !overlay.value || !event.isPrimary || event.button !== 0) return
    overlay.value.setPointerCapture(event.pointerId)
    gesture = { start: event, line, phase: 'click' }
  }

  /** 垂直位移过阈值开始拖动，松手只提交拖动或打开编辑。 */
  function updateGesture(event: PointerEvent): void {
    const current = gesture
    if (current?.start.pointerId !== event.pointerId) return
    event.stopPropagation()
    const delta = event.clientY - current.start.clientY
    if (current.phase !== 'dragging') {
      if (Math.abs(delta) >= DRAG_THRESHOLD && current.line.draggable && overlay.value) {
        current.phase = 'dragging'
        emit('dragStart', current.line.key, overlay.value)
      } else if (
        Math.max(Math.abs(delta), Math.abs(event.clientX - current.start.clientX)) >= DRAG_THRESHOLD
      ) {
        current.phase = 'moved'
      }
    }
    if (event.type === 'pointermove') {
      if (current.phase === 'dragging') emit('dragMove', delta)
      return
    }
    gesture = undefined
    if (current.phase === 'dragging') emit('dragEnd', delta)
    else if (current.phase === 'click' && current.line.editable) emit('edit', current.line.ruleId)
  }

  /** 指针取消或捕获丢失时清除手势。 */
  function cancelGesture(event: PointerEvent): void {
    if (gesture?.start.pointerId !== event.pointerId) return
    const { phase } = gesture
    gesture = undefined
    if (phase === 'dragging') emit('dragEnd')
  }

  /** 键盘和辅助技术走原生按钮激活，指针点击已由松手处理。 */
  function activate(event: MouseEvent, line: ChartAlertLine): void {
    if (event.detail === 0 && line.editable) emit('edit', line.ruleId)
  }
</script>

<style scoped>
  .alert-lines {
    position: absolute;
    inset: 0;
    z-index: 3;
    pointer-events: none;
  }

  /* 每条参考线是零高度行：虚线画在行上，标签以行为中线垂直居中。 */
  .alert-lines__row {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
  }

  .alert-lines__dash {
    position: absolute;
    right: 0;
    left: 0;
    top: 0;
    border-top: 1px dashed var(--klc-color-ui-accent);
  }

  .alert-lines__chip {
    position: absolute;
    top: 0;
    left: var(--klc-space-8);
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    height: var(--klc-space-24);
    padding-right: var(--klc-space-4);
    border: 1px solid var(--klc-color-ui-accent);
    border-radius: var(--klc-radius-sm);
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    transform: translateY(-50%);
    pointer-events: auto;
  }

  .alert-lines__trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    height: 100%;
    padding: 0 var(--klc-space-4) 0 var(--klc-space-8);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-variant-numeric: inherit;
    cursor: pointer;
    user-select: none;
  }

  .alert-lines__trigger:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .alert-lines__trigger:disabled {
    cursor: default;
  }

  .alert-lines__icon {
    width: 12px;
    height: 12px;
    flex: none;
    color: var(--klc-color-ui-accent);
  }

  .alert-lines__trigger--draggable {
    cursor: ns-resize;
    touch-action: none;
  }

  .alert-lines__condition {
    min-width: 0;
    overflow: hidden;
    color: var(--klc-color-ui-text-soft);
    text-overflow: ellipsis;
  }

  .alert-lines__close {
    --base-icon-button-icon-size: 12px;
  }
</style>
