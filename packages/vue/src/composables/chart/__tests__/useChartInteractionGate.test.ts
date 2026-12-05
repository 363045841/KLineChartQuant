/** 图表交互门：拖拽、绘图工具或区间选择任一占用时 busy。 */

import { createIdleInteractionSnapshot } from '@363045841yyt/klinechart-core'
import {
  CURSOR_DRAWING_TOOL_ID,
} from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { describe, expect, it } from 'vitest'
import { useChartInteractionGate } from '../useChartInteractionGate.js'

describe('useChartInteractionGate', () => {
  it('拖拽、绘图和区间选择任一占用时 busy', async () => {
    const interactionState = createSignal(createIdleInteractionSnapshot())
    const pointerActive = createSignal(false)
    const controller = shallowRef({ interactionState })
    const drawingController = shallowRef({ pointerActive })
    const drawingToolId = ref<string>(CURSOR_DRAWING_TOOL_ID)
    const rangeSelectMode = ref(false)
    const scope = effectScope()
    const gate = scope.run(() =>
      useChartInteractionGate({ controller, drawingController, drawingToolId, rangeSelectMode }),
    )
    if (!gate) throw new Error('Failed to create chart interaction gate')
    try {
      expect(gate.busy.value).toBe(false)

      drawingToolId.value = 'trend-line'
      await nextTick()
      expect(gate.busy.value).toBe(true)

      drawingToolId.value = CURSOR_DRAWING_TOOL_ID
      await nextTick()
      expect(gate.busy.value).toBe(false)

      pointerActive.set(true)
      await nextTick()
      expect(gate.busy.value).toBe(true)

      pointerActive.set(false)
      await nextTick()
      expect(gate.busy.value).toBe(false)

      interactionState.set({ ...createIdleInteractionSnapshot(), isDragging: true })
      await nextTick()
      expect(gate.busy.value).toBe(true)

      interactionState.set(createIdleInteractionSnapshot())
      await nextTick()
      expect(gate.busy.value).toBe(false)

      rangeSelectMode.value = true
      await nextTick()
      expect(gate.busy.value).toBe(true)
    } finally {
      scope.stop()
    }
  })
})
