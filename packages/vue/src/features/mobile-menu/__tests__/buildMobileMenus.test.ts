/** 底部菜单内容构造：分组、当前态与禁用条件都从现有状态投影，不复制界面。 */
import {
  BOX_SELECT_DRAWING_TOOL_ID,
  CURSOR_DRAWING_TOOL_ID,
  MagnetMode,
} from '@363045841yyt/klinechart-core/controllers'
import { describe, expect, it } from 'vitest'
import {
  buildMobileMenus,
  isMobileDrawingToolId,
  type MobileMenuState,
} from '../impl/buildMobileMenus.js'
import { MOBILE_MENU_ACTION } from '../types.js'

const BASE_STATE: MobileMenuState = {
  scriptsEnabled: true,
  scriptsAvailable: true,
  timeShare: false,
  activeIndicatorCount: 0,
  drawingToolId: CURSOR_DRAWING_TOOL_ID,
  rangeSelectMode: false,
  magnetMode: MagnetMode.Off,
  continuousDrawing: false,
  drawingCount: 0,
  globalDrawingLock: false,
  allDrawingsHidden: false,
  canUndo: false,
  canRedo: false,
  capturing: false,
  fullscreen: false,
  fullscreenSupported: true,
  comparisonCount: 0,
  hiddenDrawingTools: [],
  kLineShape: 'candlestick',
  volumeProfileMode: 'off',
  kLineShapeDisabled: [],
}

function stateWith(overrides: Partial<MobileMenuState>): MobileMenuState {
  return { ...BASE_STATE, ...overrides }
}

describe('buildMobileMenus', () => {
  it.each([
    {
      name: '完整能力',
      state: stateWith({}),
      groups: ['指标', '脚本', '管理'],
      hasTemplate: true,
      hasScript: true,
    },
    {
      name: '脚本关闭',
      state: stateWith({ scriptsEnabled: false }),
      groups: ['指标', '管理'],
      hasTemplate: true,
      hasScript: false,
    },
    {
      name: '分时视图',
      state: stateWith({ timeShare: true }),
      groups: ['指标', '脚本', '管理'],
      hasTemplate: false,
      hasScript: true,
    },
  ])('投影指标菜单：$name', ({ state, groups, hasTemplate, hasScript }) => {
    const menu = buildMobileMenus(state).indicators
    expect(menu.groups.map((group) => group.label)).toEqual(groups)
    const ids = menu.groups.flatMap((group) => group.items.map((item) => item.id))
    expect(ids.includes(MOBILE_MENU_ACTION.INDICATOR_TEMPLATE)).toBe(hasTemplate)
    expect(ids.includes(MOBILE_MENU_ACTION.SCRIPT_EDITOR)).toBe(hasScript)
  })

  it('drawings menu derives catalog groups and selected state', () => {
    const menu = buildMobileMenus(
      stateWith({
        drawingToolId: BOX_SELECT_DRAWING_TOOL_ID,
        magnetMode: MagnetMode.Weak,
        continuousDrawing: true,
        drawingCount: 2,
        hiddenDrawingTools: ['magnifier'],
      }),
    ).drawings
    const labels = menu.groups.map((group) => group.label)
    expect(labels.slice(0, 2)).toEqual(['基础', '线条'])
    expect(labels).toEqual(expect.arrayContaining(['磁吸', '绘制选项', '图元']))
    const items = menu.groups.flatMap((group) => group.items)
    const findItem = (id: string) => items.find((item) => item.id === id)
    expect(
      findItem(`${MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX}${BOX_SELECT_DRAWING_TOOL_ID}`)?.selected,
    ).toBe(true)
    expect(
      findItem(`${MOBILE_MENU_ACTION.MAGNET_PREFIX}${MagnetMode.Weak}`)?.selected,
    ).toBe(true)
    expect(findItem(MOBILE_MENU_ACTION.CONTINUOUS)?.value).toBe('开')
    expect(findItem(MOBILE_MENU_ACTION.CLEAR_DRAWINGS)?.disabled).toBe(false)
    expect(items.some((item) => item.id.endsWith('magnifier'))).toBe(false)
    expect(isMobileDrawingToolId(BOX_SELECT_DRAWING_TOOL_ID)).toBe(true)
    expect(isMobileDrawingToolId('unknown-tool')).toBe(false)
  })

  it('drawings menu disables destructive actions when no drawings exist', () => {
    const items = buildMobileMenus(stateWith({ drawingCount: 0 })).drawings.groups.flatMap(
      (group) => group.items,
    )
    expect(items.find((item) => item.id === MOBILE_MENU_ACTION.GLOBAL_LOCK)?.disabled).toBe(true)
    expect(items.find((item) => item.id === MOBILE_MENU_ACTION.ALL_VISIBILITY)?.disabled).toBe(true)
    expect(items.find((item) => item.id === MOBILE_MENU_ACTION.CLEAR_DRAWINGS)?.disabled).toBe(true)
  })

  it('more menu keeps panels out and reflects history, fullscreen and capture state', () => {
    const menu = buildMobileMenus(
      stateWith({ canUndo: true, fullscreen: true, capturing: true, comparisonCount: 2 }),
    ).more
    expect(menu.groups.map((group) => group.label)).toEqual([
      '快捷操作',
      '图表',
      'K 线形态',
      '筹码与市场轮廓',
      '工具',
    ])
    const items = menu.groups.flatMap((group) => group.items)
    const findItem = (id: string) => items.find((item) => item.id === id)
    expect(findItem(MOBILE_MENU_ACTION.UNDO)?.disabled).toBe(false)
    expect(findItem(MOBILE_MENU_ACTION.REDO)?.disabled).toBe(true)
    expect(findItem(MOBILE_MENU_ACTION.SCREENSHOT_DOWNLOAD)?.disabled).toBe(true)
    expect(findItem(MOBILE_MENU_ACTION.FULLSCREEN)?.label).toBe('退出全屏')
    expect(findItem(MOBILE_MENU_ACTION.FULLSCREEN)?.disabled).toBe(false)
    expect(findItem(MOBILE_MENU_ACTION.COMPARE)?.value).toBe('2')
    expect(
      items.some((item) => ['Agent', '警报', '自选股', '对象树', '设置'].includes(item.label)),
    ).toBe(false)
  })

  it('more menu disables fullscreen when the host does not support it', () => {
    const items = buildMobileMenus(stateWith({ fullscreenSupported: false })).more.groups.flatMap(
      (group) => group.items,
    )
    expect(
      items.find((item) => item.id === MOBILE_MENU_ACTION.FULLSCREEN)?.disabled,
    ).toBe(true)
  })

  it('more menu omits chart shape and profile options in time-share view', () => {
    const menu = buildMobileMenus(stateWith({ timeShare: true })).more
    const labels = menu.groups.map((group) => group.label)
    expect(labels).not.toContain('K 线形态')
    expect(labels).not.toContain('筹码与市场轮廓')
  })
})
