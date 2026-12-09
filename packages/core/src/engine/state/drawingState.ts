/**
 * 绘图状态模块：绘图工具栏快照、图元与选中集合的 SSOT。
 *
 * 工具栏只有一个可写快照：工具、非当前分组记忆、磁吸与连续绘图、全局锁。
 * 交互控制器与 Vue 都只读这里，不再保存第二份副本。
 */

import { isDrawingInteractive } from '@363045841yyt/klinechart-plot-contracts'
import { deepFreezeSnapshot } from '@/foundation/utils/deepFreezeSnapshot.js'
import { batch, computed, createSubState } from '../../foundation/reactivity/signal.js'
import {
  type ActiveMagnetMode,
  DEFAULT_DRAWING_TOOLBAR,
  type DrawingObject,
  type DrawingToolbarGroupId,
  type DrawingToolbarSnapshot,
  type DrawingToolId,
  isDurableDrawingTool,
  type MagnetMode,
  resolveDrawingToolbar,
} from '../drawing/index.js'

const GROUP_BY_TOOL: ReadonlyMap<string, DrawingToolbarGroupId> = new Map(
  resolveDrawingToolbar().flatMap((group) =>
    group.sections.flatMap((section) =>
      section.tools.map((tool) => [tool.kind, group.id] as const),
    ),
  ),
)

/** 工具所属的绘图分组；cursor / box-select 没有分组。 */
function groupOfTool(tool: DrawingToolId): DrawingToolbarGroupId | null {
  return GROUP_BY_TOOL.get(tool) ?? null
}

/** 规范化分组记忆：只保留当前目录内、且属于声明分组的工具。 */
function normalizeGroupMemory(
  input: Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>>,
): Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>> {
  const next: Partial<Record<DrawingToolbarGroupId, DrawingToolId>> = {}
  for (const [groupId, tool] of Object.entries(input)) {
    if (!isDurableDrawingTool(tool)) continue
    if (GROUP_BY_TOOL.get(tool) !== groupId) continue
    next[groupId as DrawingToolbarGroupId] = tool
  }
  return Object.freeze(next)
}

function defaultToolbar(): DrawingToolbarSnapshot {
  return DEFAULT_DRAWING_TOOLBAR
}

function snapshotDrawings(drawings: ReadonlyArray<DrawingObject>): ReadonlyArray<DrawingObject> {
  return Object.freeze(
    drawings.map(
      (drawing) =>
        deepFreezeSnapshot({
          ...drawing,
          anchors: drawing.anchors.map((anchor) => ({ ...anchor })),
        }) as DrawingObject,
    ),
  )
}

/** 仅保留已存在图元的唯一选中 id，并固定快照以供外部安全读取。 */
function snapshotSelectedDrawingIds(
  ids: ReadonlyArray<string>,
  drawings: ReadonlyArray<DrawingObject>,
): ReadonlyArray<string> {
  const existingIds = new Set(
    drawings
      .filter((drawing) => drawing.visible && isDrawingInteractive(drawing))
      .map((drawing) => drawing.id),
  )
  return Object.freeze([...new Set(ids.filter((id) => existingIds.has(id)))])
}

/** 判断两个选中快照是否完全相同，避免无意义的响应式通知。 */
function hasSameIds(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

export function createDrawingState() {
  const { signals, readonly } = createSubState({
    toolbar: defaultToolbar(),
    drawings: Object.freeze([]) as ReadonlyArray<DrawingObject>,
    selectedDrawingIds: Object.freeze([]) as ReadonlyArray<string>,
  })

  const drawingTool = computed(() => readonly.toolbar().tool)
  const magnetMode = computed(() => readonly.toolbar().magnetMode)
  const continuousDrawing = computed(() => readonly.toolbar().continuousDrawing)
  const globalDrawingLock = computed(() => readonly.toolbar().globalDrawingLock)

  return {
    readonly: {
      ...readonly,
      drawingTool,
      magnetMode,
      continuousDrawing,
      globalDrawingLock,
    },

    actions: {
      /** 恢复工具栏快照；未知工具或错位分组直接拒绝，不做静默修补。 */
      restoreToolbar(snapshot: DrawingToolbarSnapshot): void {
        if (!isDurableDrawingTool(snapshot.tool)) throw new Error(`未知绘图工具：${snapshot.tool}`)
        signals.toolbar.set(
          Object.freeze({
            tool: snapshot.tool,
            groupMemory: normalizeGroupMemory(snapshot.groupMemory),
            magnetMode: snapshot.magnetMode,
            ...(snapshot.magnetMode === 'off' && snapshot.resumeMagnetMode !== undefined
              ? { resumeMagnetMode: snapshot.resumeMagnetMode }
              : {}),
            continuousDrawing: snapshot.continuousDrawing,
            globalDrawingLock: snapshot.globalDrawingLock,
          }),
        )
      },

      /** 工具切换与分组记忆一次提交；当前组的旧值由当前工具表达。 */
      setDrawingTool(tool: DrawingToolId): void {
        if (!isDurableDrawingTool(tool)) throw new Error(`未知绘图工具：${tool}`)
        const current = signals.toolbar.peek()
        if (current.tool === tool) return
        const groupMemory: Partial<Record<DrawingToolbarGroupId, DrawingToolId>> = {
          ...current.groupMemory,
        }
        const previousGroup = groupOfTool(current.tool)
        if (previousGroup !== null) groupMemory[previousGroup] = current.tool
        const nextGroup = groupOfTool(tool)
        if (nextGroup !== null) delete groupMemory[nextGroup]
        signals.toolbar.set(
          Object.freeze({
            ...current,
            tool,
            groupMemory: Object.freeze(groupMemory),
          }),
        )
      },

      /** 磁吸切换：关闭时只记录恢复档位，开启时不再保存第二份当前值。 */
      setMagnetMode(mode: MagnetMode): void {
        const current = signals.toolbar.peek()
        if (current.magnetMode === mode) return
        if (mode === 'off') {
          const resume =
            current.magnetMode !== 'off' ? current.magnetMode : current.resumeMagnetMode
          signals.toolbar.set(
            Object.freeze({
              ...current,
              magnetMode: 'off',
              ...(resume === undefined ? {} : { resumeMagnetMode: resume }),
            }),
          )
          return
        }
        const { resumeMagnetMode: _resume, ...rest } = current
        signals.toolbar.set(Object.freeze({ ...rest, magnetMode: mode }))
      },

      setContinuousDrawing(enabled: boolean): void {
        const current = signals.toolbar.peek()
        if (current.continuousDrawing === enabled) return
        signals.toolbar.set(Object.freeze({ ...current, continuousDrawing: enabled }))
      },

      /** 全局锁只冻结图元移动，不改写各图元自身 locked。 */
      setGlobalDrawingLock(locked: boolean): void {
        const current = signals.toolbar.peek()
        if (current.globalDrawingLock === locked) return
        signals.toolbar.set(Object.freeze({ ...current, globalDrawingLock: locked }))
      },

      setDrawings(drawings: ReadonlyArray<DrawingObject>): ReadonlyArray<DrawingObject> {
        const next = snapshotDrawings(drawings)
        const selected = snapshotSelectedDrawingIds(signals.selectedDrawingIds.peek(), next)
        batch(() => {
          signals.drawings.set(next)
          if (!hasSameIds(signals.selectedDrawingIds.peek(), selected)) {
            signals.selectedDrawingIds.set(selected)
          }
        })
        return next
      },

      /** 以一个原子文档快照提交图元和选择，用户操作与历史回放共用。 */
      commitDocument(
        drawings: ReadonlyArray<DrawingObject>,
        selectedIds: ReadonlyArray<string>,
      ): void {
        const next = snapshotDrawings(drawings)
        const selected = snapshotSelectedDrawingIds(selectedIds, next)
        batch(() => {
          signals.drawings.set(next)
          signals.selectedDrawingIds.set(selected)
        })
      },

      /** 设置当前选中图元集合；不存在的 id 会被忽略。 */
      setSelectedDrawingIds(ids: ReadonlyArray<string>) {
        const next = snapshotSelectedDrawingIds(ids, signals.drawings.peek())
        if (hasSameIds(signals.selectedDrawingIds.peek(), next)) return
        signals.selectedDrawingIds.set(next)
      },

      clearDrawings() {
        batch(() => {
          signals.drawings.set(Object.freeze([]))
          signals.selectedDrawingIds.set(Object.freeze([]))
        })
      },
    },

    dispose() {
      batch(() => {
        signals.toolbar.set(defaultToolbar())
        signals.drawings.set(Object.freeze([]))
        signals.selectedDrawingIds.set(Object.freeze([]))
      })
    },
  }
}

export type DrawingStateModule = ReturnType<typeof createDrawingState>
