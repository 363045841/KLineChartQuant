// 图元右键菜单：来源判定、周期规则快照与五个 Core API 的分发。
import { createCommandRegistry, type DrawingObject } from '@363045841yyt/klinechart-core'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import {
  DRAWING_CONTEXT_MENU_ITEM,
  type DrawingContextMenuController,
  resolveContextMenuSource,
  useDrawingContextMenu,
} from '../useDrawingContextMenu'

const COPY_COMMAND = 'drawing.copy'
const CLONE_COMMAND = 'drawing.clone'

/** 构造测试图元；只声明与默认值不同的差异项。 */
function drawing(id: string, extra: Partial<DrawingObject> = {}): DrawingObject {
  return {
    id,
    kind: 'horizontal-line',
    paneId: 'main',
    visible: true,
    anchors: [{ id: `${id}:0`, price: 10 }],
    params: {},
    style: { stroke: '#fff' },
    ...extra,
  }
}

/** 用真实命令注册表装配菜单；图元集合是测试输入，批量命令只记录并回写输入。 */
function createFixture() {
  const drawings = createSignal<ReadonlyArray<DrawingObject>>([drawing('a'), drawing('b')])
  const selectedDrawingIds = createSignal<ReadonlyArray<string>>([])
  const copyDrawingsToClipboard = vi.fn(() => true)
  const copyDrawings = vi.fn((): ReadonlyArray<DrawingObject> => [])
  const applyDrawingSettings = vi.fn(
    (ids: ReadonlyArray<string>, patch: Readonly<Record<string, unknown>>): ReadonlyArray<DrawingObject> => {
      const target = new Set(ids)
      const next = drawings
        .peek()
        .map((item) => (target.has(item.id) ? { ...item, ...patch } : item))
      drawings.set(next)
      return next.filter((item) => target.has(item.id))
    },
  )
  const removeBatch = vi.fn(() => true)
  const setSelectedDrawingIds = vi.fn((ids: ReadonlyArray<string>) => selectedDrawingIds.set(ids))
  const controller = {
    getFullDrawings: () => drawings.peek(),
    applyDrawingSettings,
    copyDrawingsToClipboard,
    copyDrawings,
    removeBatch,
    selectedDrawingIds,
    setSelectedDrawingIds,
  } satisfies DrawingContextMenuController

  const registry = createCommandRegistry()
  registry.register([
    {
      id: COPY_COMMAND,
      group: 'drawing',
      title: { zh: '复制图元', en: 'Copy drawings' },
      shortcut: 'Mod+C',
      run: () => {},
    },
    {
      id: CLONE_COMMAND,
      group: 'drawing',
      title: { zh: '克隆图元', en: 'Clone drawings' },
      run: () => {},
    },
  ])
  const currentPeriod = shallowRef<string | null>('D')
  const menu = useDrawingContextMenu({
    controller: shallowRef(controller),
    commands: registry,
    currentPeriod,
  })
  return {
    controller,
    drawings,
    selectedDrawingIds,
    registry,
    menu,
    currentPeriod,
    copyDrawingsToClipboard,
    copyDrawings,
    applyDrawingSettings,
    removeBatch,
    setSelectedDrawingIds,
  }
}

/** 展平全部分组，避免用例依赖分组边界。 */
function items(menu: ReturnType<typeof useDrawingContextMenu>) {
  return menu.groups.value.flatMap((group) => group.items)
}

/** 取周期可见性父项的子项。 */
function timeframeItems(menu: ReturnType<typeof useDrawingContextMenu>) {
  return (
    items(menu).find((item) => item.id === DRAWING_CONTEXT_MENU_ITEM.PERIOD_VISIBILITY)?.children ??
    []
  )
}

describe('绘图图元右键菜单', () => {
  it('按命中结果区分图表与图元来源', () => {
    const target = drawing('a')
    expect(resolveContextMenuSource(null, { kind: 'canvas', x: 0, y: 0 })).toEqual({
      kind: 'chart',
    })
    expect(
      resolveContextMenuSource({ hitTestAt: () => target }, { kind: 'canvas', x: 10, y: 20 }),
    ).toEqual({
      kind: 'drawing',
      drawingId: 'a',
    })
  })

  it('对象树只有图元行命中图元来源', () => {
    expect(
      resolveContextMenuSource(null, { kind: 'object', source: 'a', objectKind: 'drawing' }),
    ).toEqual({ kind: 'drawing', drawingId: 'a' })
    expect(
      resolveContextMenuSource(null, { kind: 'object', source: 'i', objectKind: 'indicator' }),
    ).toBeNull()
    expect(
      resolveContextMenuSource(null, { kind: 'object', source: 's', objectKind: 'system' }),
    ).toBeNull()
  })

  it('按 group 拆分，并复用复制与克隆的命令快捷键文案', () => {
    const { menu, registry } = createFixture()
    menu.capture('a')

    expect(menu.groups.value.map((group) => group.id)).toEqual(['copy', 'visibility', 'remove'])
    expect(items(menu).map((item) => item.label)).toEqual([
      '复制',
      '克隆',
      '时间周期可见性',
      '锁定',
      '隐藏',
      '移除',
    ])
    expect(items(menu)[0]?.shortcut).toBe(registry.formatShortcut('Mod+C'))
    expect(items(menu)[1]?.shortcut).toBeUndefined()
  })

  it('周期子菜单只有四个规则选项，默认勾选所有时间周期', () => {
    const { menu } = createFixture()
    menu.capture('a')

    expect(timeframeItems(menu).map((item) => item.label)).toEqual([
      '当前及以上时间周期',
      '当前及以下时间周期',
      '仅当前时间周期',
      '所有时间周期',
    ])
    expect(timeframeItems(menu).map((item) => item.checked)).toEqual([false, false, false, true])
  })

  it('选择规则时按当前周期写入同一份快照', () => {
    const { menu, applyDrawingSettings } = createFixture()
    menu.capture('a')

    menu.select('above', DRAWING_CONTEXT_MENU_ITEM.PERIOD_VISIBILITY)
    expect(applyDrawingSettings).toHaveBeenCalledWith(['a'], {
      timeframeVisibility: { mode: 'above', period: 'D' },
    })
    expect(timeframeItems(menu).map((item) => item.checked)).toEqual([true, false, false, false])
  })

  it('跨周期打开菜单时按已保存的模式勾选，重新选择时才更新参考周期', () => {
    const { menu, currentPeriod, applyDrawingSettings, drawings } = createFixture()
    drawings.set([drawing('a', { timeframeVisibility: { mode: 'current', period: 'D' } })])
    currentPeriod.value = '240'
    menu.capture('a')

    expect(timeframeItems(menu).find((item) => item.checked)?.id).toBe('current')
    expect(applyDrawingSettings).not.toHaveBeenCalled()

    menu.select('current', DRAWING_CONTEXT_MENU_ITEM.PERIOD_VISIBILITY)
    expect(applyDrawingSettings).toHaveBeenCalledWith(['a'], {
      timeframeVisibility: { mode: 'current', period: '240' },
    })
  })

  it('分时视图不展示周期可见性项', () => {
    const { menu, currentPeriod } = createFixture()
    currentPeriod.value = null
    menu.capture('a')

    expect(items(menu).map((item) => item.id)).not.toContain(
      DRAWING_CONTEXT_MENU_ITEM.PERIOD_VISIBILITY,
    )
  })

  it('未选中图元只操作自身，并把选中态同步到同一范围', () => {
    const { menu, setSelectedDrawingIds } = createFixture()
    menu.capture('a')

    expect(setSelectedDrawingIds).toHaveBeenCalledWith(['a'])
  })

  it('已选中图元保留整组操作范围', () => {
    const {
      menu,
      selectedDrawingIds,
      setSelectedDrawingIds,
      copyDrawingsToClipboard,
      copyDrawings,
      applyDrawingSettings,
      removeBatch,
    } = createFixture()
    selectedDrawingIds.set(['a', 'b'])
    menu.capture('a')

    expect(setSelectedDrawingIds).not.toHaveBeenCalled()
    menu.select(DRAWING_CONTEXT_MENU_ITEM.COPY)
    expect(copyDrawingsToClipboard).toHaveBeenCalledWith(['a', 'b'])
    menu.select(DRAWING_CONTEXT_MENU_ITEM.CLONE)
    expect(copyDrawings).toHaveBeenCalledWith(['a', 'b'])
    menu.select(DRAWING_CONTEXT_MENU_ITEM.LOCK)
    expect(applyDrawingSettings).toHaveBeenCalledWith(['a', 'b'], { locked: true })
    menu.select(DRAWING_CONTEXT_MENU_ITEM.HIDE)
    expect(applyDrawingSettings).toHaveBeenCalledWith(['a', 'b'], { visible: false })
    menu.select(DRAWING_CONTEXT_MENU_ITEM.REMOVE)
    expect(removeBatch).toHaveBeenCalledWith(['a', 'b'])
  })

  it('全部锁定时切换为解锁并禁用移除；混合锁定仍执行锁定', () => {
    const { menu, applyDrawingSettings, drawings, selectedDrawingIds } = createFixture()
    drawings.set([drawing('a', { locked: true })])
    menu.capture('a')

    expect(items(menu)[3]?.label).toBe('解锁')
    expect(items(menu)[5]?.disabled).toBe(true)
    menu.select(DRAWING_CONTEXT_MENU_ITEM.LOCK)
    expect(applyDrawingSettings).toHaveBeenCalledWith(['a'], { locked: false })

    drawings.set([drawing('a', { locked: true }), drawing('b')])
    selectedDrawingIds.set(['a', 'b'])
    menu.capture('a')
    expect(items(menu)[3]?.label).toBe('锁定')
    expect(items(menu)[5]?.disabled).toBe(false)
    menu.select(DRAWING_CONTEXT_MENU_ITEM.LOCK)
    expect(applyDrawingSettings).toHaveBeenLastCalledWith(['a', 'b'], { locked: true })
  })

  it('动作只认打开瞬间的快照，不随之后选中变化', () => {
    const { menu, copyDrawings, selectedDrawingIds } = createFixture()
    menu.capture('a')
    selectedDrawingIds.set(['b'])

    menu.select(DRAWING_CONTEXT_MENU_ITEM.CLONE)
    expect(copyDrawings).toHaveBeenCalledWith(['a'])
  })
})
