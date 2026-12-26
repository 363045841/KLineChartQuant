import { describe, expect, it, vi } from 'vitest'
import { createDrawingCommandsFixture } from '../../__tests__/helpers/drawingDocumentFixture'
import type { PersistedDrawingAnchor } from '../../types.js'

/** 复制测试用图元时整体平移价格；垂直线没有价格轴。 */
function shiftAnchorPrice(anchor: PersistedDrawingAnchor, delta: number): PersistedDrawingAnchor {
  if (anchor.type === 'vertical') return anchor
  return { ...anchor, price: anchor.price + delta }
}

function fixture() {
  const requestDraw = vi.fn()
  return { ...createDrawingCommandsFixture(requestDraw), requestDraw }
}

function addLine(commands: ReturnType<typeof fixture>['commands'], price = 10) {
  return commands.create({
    kind: 'horizontal-line',
    paneId: 'main',
    anchors: [{ price }],
    style: { stroke: '#2962ff', strokeWidth: 1, strokeStyle: 'solid' },
  })
}

describe('drawing history', () => {
  it('clones a selection atomically with fresh IDs and restores the whole group in one undo/redo', () => {
    const { commands, document, state } = fixture()
    const a = commands.create({
      kind: 'fib-retracement',
      paneId: 'main',
      locked: true,
      anchors: [
        { timestamp: 0, price: 10 },
        { timestamp: 500, price: 20 },
      ],
      labels: { 'level:0': { text: 'channel', position: 'center' } },
      params: { levels: [{ ratio: 0, color: '#2962ff', enabled: true }] },
      style: { stroke: '#f00' },
    })
    const b = addLine(commands, 20)
    state.actions.setSelectedDrawingIds([a.id, b.id])
    const before = document.listDrawings()
    const observed: string[][] = []
    const unsubscribe = state.readonly.drawings.subscribe(() => {
      observed.push([...state.readonly.selectedDrawingIds.peek()])
    })
    const copies = commands.duplicate(
      [a, b].map((drawing) => ({
        source: drawing,
        anchors: drawing.anchors.map((anchor) => shiftAnchorPrice(anchor, 5)),
      })),
    )
    unsubscribe()
    expect(copies).toHaveLength(2)
    expect(observed).toEqual([copies.map((drawing) => drawing.id)])
    expect(copies[0]!.id).not.toBe(a.id)
    expect(copies[0]!.anchors.every((anchor, index) => anchor.id !== a.anchors[index]!.id)).toBe(
      true,
    )
    expect(copies[0]!.anchors).toHaveLength(a.anchors.length)
    expect(copies[0]!).toMatchObject({
      visible: true,
      locked: false,
      labels: a.labels,
      params: a.params,
      style: a.style,
    })
    expect(copies[0]!.params).not.toBe(a.params)
    expect(document.listDrawings().slice(0, 2)).toEqual(before)
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings()).toEqual(before)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([a.id, b.id])
    expect(commands.history.redo()).toBe(true)
    expect(document.listDrawings().slice(2)).toEqual(copies)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual(copies.map((drawing) => drawing.id))
  })

  it('previews settings without history, then commits them as one undo step', () => {
    const { commands, document } = fixture()
    const line = addLine(commands)
    const before = document.listDrawings()
    commands.beginSettingsPreview()
    expect(commands.isSettingsPreviewing()).toBe(true)
    expect(commands.history.undo()).toBe(false)
    expect(() =>
      commands.create({
        kind: 'horizontal-line',
        paneId: 'main',
        anchors: [{ price: 20 }],
        style: { stroke: '#2962ff' },
      }),
    ).toThrow()
    commands.previewSettings([line.id], { 'style.stroke': '#f00' })
    commands.previewSettings([line.id], { 'style.strokeWidth': 3 })
    expect(document.listDrawings()[0]?.style).toMatchObject({
      stroke: '#ff0000',
      strokeWidth: 3,
    })
    expect(commands.history.undo()).toBe(false)
    commands.commitSettingsPreview()
    expect(commands.isSettingsPreviewing()).toBe(false)
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings()).toEqual(before)
  })

  it('cancels settings preview by restoring the opening snapshot without history', () => {
    const { commands, document } = fixture()
    const line = addLine(commands)
    const before = document.listDrawings()
    commands.beginSettingsPreview()
    commands.previewSettings([line.id], { 'style.stroke': '#f00' })
    commands.cancelSettingsPreview()
    expect(commands.isSettingsPreviewing()).toBe(false)
    expect(document.listDrawings()).toEqual(before)
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings()).toEqual([])
  })

  it('rejects a second preview and mutations during preview', () => {
    const { commands } = fixture()
    const line = addLine(commands)
    commands.beginSettingsPreview()
    expect(() => commands.beginSettingsPreview()).toThrow()
    expect(() => commands.applySettings([line.id], { visible: false })).toThrow()
    expect(() => commands.commitDrag(line.id, line.anchors)).toThrow()
    commands.cancelSettingsPreview()
  })

  it('rejects the entire clone when a source or placement is invalid', () => {
    const { commands, document, state } = fixture()
    const a = addLine(commands)
    const before = document.snapshot()
    expect(
      commands.duplicate([
        { source: a, anchors: a.anchors },
        { source: a, anchors: a.anchors },
      ]),
    ).toEqual([])
    expect(commands.duplicate([{ source: a, anchors: [] }])).toEqual([])
    expect(
      commands.duplicate([{ source: { ...a, paneId: 'missing' }, anchors: a.anchors }]),
    ).toEqual([])
    expect(document.snapshot()).toEqual(before)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([a.id])
  })

  it('duplicates a detached snapshot as one visible unlocked edit', () => {
    const { commands, document, state } = fixture()
    const source = addLine(commands, 10)
    commands.remove(source.id)
    expect(document.listDrawings()).toEqual([])

    const copies = commands.duplicate([{ source, anchors: source.anchors }])
    expect(copies).toHaveLength(1)
    expect(copies[0]!.id).not.toBe(source.id)
    expect(copies[0]!).toMatchObject({ visible: true, locked: false })
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([copies[0]!.id])

    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings()).toEqual([])
  })

  it('hides individual and all drawings as reversible edits while clearing hidden selection', () => {
    const { commands, document, state } = fixture()
    const a = addLine(commands)
    const b = addLine(commands, 20)
    state.actions.setSelectedDrawingIds([a.id, b.id])

    commands.applySettings([a.id], { visible: false })
    expect(document.listDrawings().map((drawing) => drawing.visible)).toEqual([false, true])
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([b.id])
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings().map((drawing) => drawing.visible)).toEqual([true, true])
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([a.id, b.id])
    expect(commands.history.redo()).toBe(true)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([b.id])

    commands.applySettings([b.id], { visible: false })
    expect(document.listDrawings().every((drawing) => !drawing.visible)).toBe(true)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([])
    commands.applySettings([a.id, b.id], { visible: true })
    expect(document.listDrawings().every((drawing) => drawing.visible)).toBe(true)
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings().every((drawing) => !drawing.visible)).toBe(true)
  })

  it('restores IDs, order and selection across create, delete, undo and redo', () => {
    const { commands, document, state } = fixture()
    const first = addLine(commands)
    const second = addLine(commands, 20)
    expect(commands.remove(first.id)).toBe(true)
    expect(document.listDrawings().map((drawing) => drawing.id)).toEqual([second.id])
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings().map((drawing) => drawing.id)).toEqual([first.id, second.id])
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([second.id])
    expect(commands.history.undo()).toBe(true)
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([first.id])
    expect(commands.history.redo()).toBe(true)
    expect(document.getDrawing(second.id)?.anchors).toEqual(second.anchors)
  })

  it('treats a batch edit and drag as one step and restores a locked drawing', () => {
    const { commands, document } = fixture()
    const a = addLine(commands)
    const b = addLine(commands, 20)
    commands.applySettings([a.id, b.id], { locked: true, 'style.strokeWidth': 3 })
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings().map((drawing) => drawing.style.strokeWidth)).toEqual([1, 1])
    expect(commands.history.redo()).toBe(true)
    expect(document.listDrawings().every((drawing) => drawing.locked)).toBe(true)
    commands.applySettings([a.id, b.id], { locked: false })
    commands.commitDrags([
      { id: a.id, anchors: [shiftAnchorPrice(a.anchors[0]!, 20)] },
      { id: b.id, anchors: [shiftAnchorPrice(b.anchors[0]!, 20)] },
    ])
    expect(commands.history.undo()).toBe(true)
    expect(document.listDrawings().map((drawing) => drawing.anchors[0]?.price)).toEqual([10, 20])
  })

  it('does not record no-ops and invalidates redo on the next real edit', () => {
    const { commands, document } = fixture()
    const a = addLine(commands)
    expect(commands.update({ ...a })).not.toBeNull()
    expect(commands.history.undo()).toBe(true)
    expect(commands.history.canRedo.peek()).toBe(true)
    expect(commands.remove('unknown')).toBe(false)
    expect(commands.history.canRedo.peek()).toBe(true)
    addLine(commands, 30)
    expect(commands.history.canRedo.peek()).toBe(false)
    expect(document.getDrawing(a.id)).toBeNull()
  })

  it('keeps import undoable but resets the baseline for external writes', () => {
    const { commands, document, state } = fixture()
    const a = addLine(commands)
    commands.importDrawings([])
    expect(commands.history.undo()).toBe(true)
    expect(document.getDrawing(a.id)).not.toBeNull()
    commands.syncExternalDrawings([])
    expect(commands.history.canUndo.peek()).toBe(false)
    expect(commands.history.undo()).toBe(false)
    addLine(commands)
    state.actions.clearDrawings()
    expect(commands.history.canUndo.peek()).toBe(false)
  })

  it('does not record a failed locked drag or an empty clear', () => {
    const { commands, document, requestDraw } = fixture()
    commands.clear()
    expect(requestDraw).not.toHaveBeenCalled()
    const a = addLine(commands)
    commands.applySettings([a.id], { locked: true })
    const count = requestDraw.mock.calls.length
    expect(
      commands.commitDrag(a.id, [{ id: a.anchors[0]!.id, type: 'horizontal', price: 99 }]),
    ).toBeNull()
    expect(requestDraw).toHaveBeenCalledTimes(count)
    expect(commands.history.undo()).toBe(true)
    expect(document.getDrawing(a.id)?.locked).toBeUndefined()
  })
})
