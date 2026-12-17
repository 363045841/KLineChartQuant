/** 交互会话状态：拖拽模式与绘图冻结目标由一个会话联合表达，不靠冗余标志同步。 */
import { describe, expect, it } from 'vitest'
import { createSignal } from '@/foundation/reactivity/signal'
import { createInteractionState } from '../interactionState'

function createSession() {
  const state = createInteractionState({
    visibleRange$: createSignal(null),
    scroll$: createSignal(null),
    dpr$: createSignal(null),
    scheduleDraw: () => {},
  })
  return state
}

describe('interaction session state', () => {
  it('keeps drag mode and dragging status as one coherent fact', () => {
    const state = createSession()
    expect(state.readonly.interactionSnapshot.peek().isDragging).toBe(false)
    expect(state.readonly.dragMode.peek()).toBeNull()

    expect(state.actions.beginDrag('pan')).toBe(true)
    expect(state.readonly.dragMode.peek()).toBe('pan')
    expect(state.readonly.interactionSnapshot.peek().isDragging).toBe(true)
    expect(state.actions.beginDrag('explore')).toBe(false)

    expect(state.actions.transitionDragMode('explore')).toBe(true)
    expect(state.readonly.dragMode.peek()).toBe('explore')
    state.actions.endDrag()
    expect(state.readonly.dragMode.peek()).toBeNull()
    expect(state.readonly.interactionSnapshot.peek().isDragging).toBe(false)
  })

  it('keeps live drawing hover updating while a drag session owns the frozen target', () => {
    const state = createSession()
    const frozen = { target: 'anchor' as const, cursor: 'ew-resize' as const }
    const live = { target: 'all' as const, cursor: 'move' as const }
    state.actions.beginDrawingDrag(frozen)
    state.actions.setDrawingHover(live)

    expect(state.readonly.interactionSnapshot.peek().drawingHoverTarget).toBe('anchor')
    state.actions.endDrawingDrag()
    expect(state.readonly.interactionSnapshot.peek().drawingHoverTarget).toBe('all')
  })

  it('does not allow a drag transition to leave an impossible pair of fields', () => {
    const state = createSession()
    expect(state.actions.transitionDragMode('pan')).toBe(false)
    expect(state.actions.beginDrag('scale-price')).toBe(true)
    expect(state.actions.beginDrawingDrag({ target: 'all', cursor: 'move' })).toBe(false)
  })
})
