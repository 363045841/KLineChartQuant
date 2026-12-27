/**
 * 底部菜单内容构造：只把现有图表状态与动作投影成菜单分组，不持有第二份状态。
 */
import { type ChartSettings, DEFAULT_SETTINGS } from '@363045841yyt/klinechart-core/config'
import {
  BOX_SELECT_DRAWING_TOOL_ID,
  CURSOR_DRAWING_TOOL_ID,
  MagnetMode,
  type DrawingToolId,
} from '@363045841yyt/klinechart-core/controllers'
import {
  type DrawingToolbarGroup,
  resolveDrawingToolbar,
} from '@363045841yyt/klinechart-core/engine/drawing'
import { DRAWING_TOOL_ICONS } from '@vue-src/components/toolbar/icons/drawingToolIcons.js'
import { MAGNET_OPTION_LIST } from '@vue-src/components/toolbar/magnetOptions.js'
import { RANGE_SELECT_UI_TOOL_ID } from '@vue-src/components/toolbar/toolbarToolIds.js'
import type { ToolbarToolId } from '@vue-src/components/toolbar/useDrawingToolbar.js'
import { chartScreenshotLabels } from '@vue-src/composables/chart/useChartScreenshot.js'
import {
  getKlcIconComponent,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconArrowsHorizontal,
  IconCandlestick,
  IconClipboard,
  IconCode,
  IconCommand,
  IconDownload,
  IconEraser,
  IconEye,
  IconEyeOff,
  IconFootprint,
  IconLayoutGrid,
  IconLock,
  IconLockOpen,
  IconMarquee2,
  IconMathFunction,
  IconMaximize,
  IconMinimize,
  IconPencil,
  IconPointer,
  IconProfileOff,
  IconProfileSvp,
  IconProfileTpo,
  IconProfileVrvp,
  IconTemplate,
} from '@vue-src/icons/index.js'
import type { Component } from 'vue'
import {
  MOBILE_MENU_ACTION,
  type MobileMenuContent,
  type MobileMenuGroup,
  type MobileMenuItem,
  type MobileMenus,
} from '../types.js'

/** 构造菜单所需状态；全部来自 KLineChart 既有响应式投影。 */
export interface MobileMenuState {
  readonly scriptsEnabled: boolean
  readonly scriptsAvailable: boolean
  readonly timeShare: boolean
  readonly activeIndicatorCount: number
  readonly drawingToolId: DrawingToolId
  readonly rangeSelectMode: boolean
  readonly magnetMode: MagnetMode
  readonly continuousDrawing: boolean
  readonly drawingCount: number
  readonly globalDrawingLock: boolean
  readonly allDrawingsHidden: boolean
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly capturing: boolean
  readonly fullscreen: boolean
  readonly fullscreenSupported: boolean
  readonly comparisonCount: number
  readonly hiddenDrawingTools: readonly string[]
  readonly kLineShape: string
  readonly volumeProfileMode: string
  readonly kLineShapeDisabled: readonly string[]
}

const DRAWING_TOOLBAR_GROUPS: readonly DrawingToolbarGroup[] = resolveDrawingToolbar()

const KLINE_SHAPE_SETTING = DEFAULT_SETTINGS.find((setting) => setting.path === 'klineShape')
const VOLUME_PROFILE_SETTING = DEFAULT_SETTINGS.find(
  (setting) => setting.path === 'volumeProfileMode',
)
const KLINE_SHAPE_OPTIONS = KLINE_SHAPE_SETTING?.options ?? []
const VOLUME_PROFILE_OPTIONS = VOLUME_PROFILE_SETTING?.options ?? []
const KLINE_SHAPE_VALUES: ReadonlySet<string> = new Set(
  KLINE_SHAPE_OPTIONS.map((option) => option.value),
)
const VOLUME_PROFILE_VALUES: ReadonlySet<string> = new Set(
  VOLUME_PROFILE_OPTIONS.map((option) => option.value),
)
const PROFILE_MODE_ICONS: Readonly<Record<string, Component>> = {
  off: IconProfileOff,
  vrvp: IconProfileVrvp,
  svp: IconProfileSvp,
  tpo: IconProfileTpo,
}

/**
 * 校验菜单动作中的 K 线形态取值。
 *
 * @param value 形态值
 * @returns 是否为 Core 设置声明的合法形态
 */
export function isMobileKLineShapeValue(
  value: string,
): value is NonNullable<ChartSettings['klineShape']> {
  return KLINE_SHAPE_VALUES.has(value)
}

/**
 * 校验菜单动作中的筹码与市场轮廓取值。
 *
 * @param value 轮廓模式值
 * @returns 是否为 Core 设置声明的合法模式
 */
export function isMobileVolumeProfileValue(
  value: string,
): value is NonNullable<ChartSettings['volumeProfileMode']> {
  return VOLUME_PROFILE_VALUES.has(value)
}

/** 底部绘图菜单可下发的工具 id 全集：由同一份工具栏目录推导，分发时做类型收窄。 */
const MOBILE_DRAWING_TOOL_IDS: ReadonlySet<string> = new Set<string>([
  CURSOR_DRAWING_TOOL_ID,
  BOX_SELECT_DRAWING_TOOL_ID,
  RANGE_SELECT_UI_TOOL_ID,
  ...DRAWING_TOOLBAR_GROUPS.flatMap((group) =>
    group.sections.flatMap((section) => section.tools.map((tool) => tool.kind)),
  ),
])

/**
 * 判断菜单动作中的工具 id 是否为受支持工具。
 *
 * @param value 工具 id
 * @returns 可安全交给绘图控制器
 */
export function isMobileDrawingToolId(value: string): value is ToolbarToolId {
  return MOBILE_DRAWING_TOOL_IDS.has(value)
}

/** 底部绘图菜单沿用左栏工具大类；隐藏工具按当前视图过滤。 */
function buildDrawingGroups(state: MobileMenuState): MobileMenuGroup[] {
  const hidden = new Set(state.hiddenDrawingTools)
  const selectedToolId = state.rangeSelectMode ? RANGE_SELECT_UI_TOOL_ID : state.drawingToolId
  return DRAWING_TOOLBAR_GROUPS.map((group) => ({
    id: group.id,
    label: group.title,
    items: group.sections.flatMap((section) =>
      section.tools
        .filter((tool) => !hidden.has(tool.kind))
        .map(
          (tool): MobileMenuItem => ({
            id: `${MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX}${tool.kind}`,
            label: tool.label,
            icon: DRAWING_TOOL_ICONS[tool.kind],
            selected: tool.kind === selectedToolId,
          }),
        ),
    ),
  })).filter((group) => group.items.length > 0)
}

/** 构造三个可展开菜单的只读内容。 */
export function buildMobileMenus(state: MobileMenuState): MobileMenus {
  const indicatorGroups: MobileMenuGroup[] = [
    {
      id: 'indicators',
      label: '指标',
      items: [
        {
          id: MOBILE_MENU_ACTION.INDICATOR_SELECT,
          label: '指标选择',
          icon: IconMathFunction,
        },
        ...(state.timeShare
          ? []
          : [
              {
                id: MOBILE_MENU_ACTION.INDICATOR_TEMPLATE,
                label: '指标模板',
                icon: IconTemplate,
              } satisfies MobileMenuItem,
            ]),
      ],
    },
  ]
  if (state.scriptsEnabled) {
    indicatorGroups.push({
      id: 'scripts',
      label: '脚本',
      items: [
        {
          id: MOBILE_MENU_ACTION.SCRIPT_EDITOR,
          label: '代码编辑器',
          icon: IconCode,
          disabled: !state.scriptsAvailable,
        },
      ],
    })
  }
  indicatorGroups.push({
    id: 'indicator-manage',
    label: '管理',
    items: [
      {
        id: MOBILE_MENU_ACTION.INDICATOR_CLEAR,
        label: '移除所有指标',
        icon: IconEraser,
        disabled: state.activeIndicatorCount === 0,
      },
    ],
  })

  const drawingBaseItems: MobileMenuItem[] = [
    {
      id: `${MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX}${CURSOR_DRAWING_TOOL_ID}`,
      label: '光标',
      icon: IconPointer,
      selected: !state.rangeSelectMode && state.drawingToolId === CURSOR_DRAWING_TOOL_ID,
    },
    {
      id: `${MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX}${BOX_SELECT_DRAWING_TOOL_ID}`,
      label: '框选',
      icon: IconMarquee2,
      selected: !state.rangeSelectMode && state.drawingToolId === BOX_SELECT_DRAWING_TOOL_ID,
    },
    {
      id: `${MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX}${RANGE_SELECT_UI_TOOL_ID}`,
      label: '区间选择',
      icon: IconArrowsHorizontal,
      selected: state.rangeSelectMode,
    },
  ]
  const drawingGroups: MobileMenuGroup[] = [
    { id: 'drawing-base', label: '基础', items: drawingBaseItems },
    ...buildDrawingGroups(state),
    {
      id: 'drawing-magnet',
      label: '磁吸',
      items: MAGNET_OPTION_LIST.map(
        (option): MobileMenuItem => ({
          id: `${MOBILE_MENU_ACTION.MAGNET_PREFIX}${option.id}`,
          label: option.label,
          icon: option.icon,
          selected: state.magnetMode === option.id,
        }),
      ),
    },
    {
      id: 'drawing-options',
      label: '绘制选项',
      items: [
        {
          id: MOBILE_MENU_ACTION.CONTINUOUS,
          label: '连续绘图',
          icon: IconPencil,
          value: state.continuousDrawing ? '开' : '关',
          selected: state.continuousDrawing,
        },
      ],
    },
    {
      id: 'drawing-actions',
      label: '图元',
      items: [
        {
          id: MOBILE_MENU_ACTION.GLOBAL_LOCK,
          label: state.globalDrawingLock ? '解锁全部图元' : '锁定全部图元',
          icon: state.globalDrawingLock ? IconLockOpen : IconLock,
          selected: state.globalDrawingLock,
          disabled: state.drawingCount === 0 && !state.globalDrawingLock,
        },
        {
          id: MOBILE_MENU_ACTION.ALL_VISIBILITY,
          label: state.allDrawingsHidden ? '显示所有图元' : '隐藏所有图元',
          icon: state.allDrawingsHidden ? IconEye : IconEyeOff,
          selected: state.allDrawingsHidden,
          disabled: state.drawingCount === 0,
        },
        {
          id: MOBILE_MENU_ACTION.CLEAR_DRAWINGS,
          label: '删除所有图元',
          icon: IconEraser,
          disabled: state.drawingCount === 0,
        },
      ],
    },
  ]

  const moreGroups: MobileMenuGroup[] = [
    {
      id: 'quick-actions',
      label: '快捷操作',
      items: [
        {
          id: MOBILE_MENU_ACTION.UNDO,
          label: '撤回',
          icon: IconArrowBackUp,
          disabled: !state.canUndo,
        },
        {
          id: MOBILE_MENU_ACTION.REDO,
          label: '重做',
          icon: IconArrowForwardUp,
          disabled: !state.canRedo,
        },
        {
          id: MOBILE_MENU_ACTION.SCREENSHOT_DOWNLOAD,
          label: chartScreenshotLabels.download,
          icon: IconDownload,
          disabled: state.capturing,
        },
        {
          id: MOBILE_MENU_ACTION.SCREENSHOT_COPY,
          label: chartScreenshotLabels.copy,
          icon: IconClipboard,
          disabled: state.capturing,
        },
        {
          id: MOBILE_MENU_ACTION.FULLSCREEN,
          label: state.fullscreen ? '退出全屏' : '全屏显示',
          icon: state.fullscreen ? IconMinimize : IconMaximize,
          selected: state.fullscreen,
          disabled: !state.fullscreenSupported,
        },
      ],
    },
    {
      id: 'chart',
      label: '图表',
      items: [
        {
          id: MOBILE_MENU_ACTION.COMPARE,
          label: '比较商品',
          icon: IconArrowsHorizontal,
          ...(state.comparisonCount > 0 ? { value: `${state.comparisonCount}` } : {}),
        },
        {
          id: MOBILE_MENU_ACTION.LAYOUT,
          label: '同屏布局',
          icon: IconLayoutGrid,
        },
        {
          id: MOBILE_MENU_ACTION.FOOTPRINT,
          label: '足迹图设置',
          icon: IconFootprint,
        },
      ],
    },
    ...(state.timeShare
      ? []
      : [
          {
            id: 'kline-shape',
            label: KLINE_SHAPE_SETTING?.label ?? 'K 线形态',
            items: KLINE_SHAPE_OPTIONS.map(
              (option): MobileMenuItem => ({
                id: `${MOBILE_MENU_ACTION.SHAPE_PREFIX}${option.value}`,
                label: option.label,
                icon: getKlcIconComponent(option.value) ?? IconCandlestick,
                selected: option.value === state.kLineShape,
                disabled: state.kLineShapeDisabled.includes(option.value),
              }),
            ),
          },
          {
            id: 'volume-profile',
            label: VOLUME_PROFILE_SETTING?.label ?? '筹码与市场轮廓',
            items: VOLUME_PROFILE_OPTIONS.map(
              (option): MobileMenuItem => ({
                id: `${MOBILE_MENU_ACTION.PROFILE_PREFIX}${option.value}`,
                label: option.label,
                icon: PROFILE_MODE_ICONS[option.value] ?? IconProfileOff,
                selected: option.value === state.volumeProfileMode,
              }),
            ),
          },
        ]),
    {
      id: 'tools',
      label: '工具',
      items: [
        {
          id: MOBILE_MENU_ACTION.COMMAND_PALETTE,
          label: '命令面板',
          icon: IconCommand,
        },
      ],
    },
  ]

  return {
    indicators: { label: '指标', groups: indicatorGroups },
    drawings: { label: '绘图', groups: drawingGroups },
    more: { label: '更多', groups: moreGroups },
  }
}
