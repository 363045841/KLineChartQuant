/**
 * Vue 层 KCQ Hairline Precision 图标组件注册表与具名组件导出。
 *
 * 所有几何规格单一事实源位于 `@363045841yyt/klinechart-core/icons`，
 * 本层仅提供轻量无状态 Vue VNode 包装与按名称检索能力。
 */
import {
  getKlcIconSpec,
  KLC_ALL_ICON_SPECS,
  type KlcIconCategory,
  type KlcIconGrid,
  type KlcIconSpec,
  requireKlcIconSpec,
} from '@363045841yyt/klinechart-core/icons'
import type { Component } from 'vue'
import { createKlcIconComponent } from './impl/createIconComponent.js'
import KlcIcon from './KlcIcon.vue'

export type { KlcIconCategory, KlcIconGrid, KlcIconSpec }
export { createKlcIconComponent, getKlcIconSpec, KLC_ALL_ICON_SPECS, KlcIcon, requireKlcIconSpec }

/** 全量图标 ID -> Vue 组件映射表。 */
export const KLC_ICONS: Readonly<Record<string, Component>> = Object.freeze(
  Object.fromEntries(KLC_ALL_ICON_SPECS.map((spec) => [spec.id, createKlcIconComponent(spec)])),
)

/** 按图标 ID 安全读取 Vue 组件。 */
export function getKlcIconComponent(id: string): Component | undefined {
  return KLC_ICONS[id]
}

/** 按图标 ID 读取必填 Vue 组件；缺失时立刻报错。 */
export function requireKlcIconComponent(id: string): Component {
  const comp = KLC_ICONS[id]
  if (!comp) {
    throw new Error(`[klc-vue-icons] 未注册的图标组件 ID: "${id}"`)
  }
  return comp
}

// ── 导航与窗格拓扑 ──────────────────────────────────────────────────────
export const IconChevronMicroRight = requireKlcIconComponent('chevron-micro-right')
export const IconChevronDown = requireKlcIconComponent('chevron-down')
export const IconChevronUp = requireKlcIconComponent('chevron-up')
export const IconChevronLeft = requireKlcIconComponent('chevron-left')
export const IconChevronRight = requireKlcIconComponent('chevron-right')
export const IconChevronsRight = requireKlcIconComponent('chevrons-right')
export const IconArrowLeft = requireKlcIconComponent('arrow-left')
export const IconArrowRight = requireKlcIconComponent('arrow-right')
export const IconArrowUp = requireKlcIconComponent('arrow-up')
export const IconArrowDown = requireKlcIconComponent('arrow-down')
export const IconArrowUpRight = requireKlcIconComponent('arrow-up-right')
export const IconArrowDownRight = requireKlcIconComponent('arrow-down-right')
export const IconArrowBarUp = requireKlcIconComponent('arrow-bar-up')
export const IconArrowBarDown = requireKlcIconComponent('arrow-bar-down')
export const IconArrowsHorizontal = requireKlcIconComponent('arrows-horizontal')
export const IconArrowsMove = requireKlcIconComponent('arrows-move')
export const IconExternalLink = requireKlcIconComponent('external-link')
export const IconMaximize = requireKlcIconComponent('maximize')
export const IconMinimize = requireKlcIconComponent('minimize')
export const IconWindowMaximize = requireKlcIconComponent('window-maximize')
export const IconLayoutSidebar = requireKlcIconComponent('layout-sidebar')
export const IconLayoutSidebarLeftExpand = requireKlcIconComponent('layout-sidebar-left-expand')
export const IconLayoutSidebarRightExpand = requireKlcIconComponent('layout-sidebar-right-expand')
export const IconLayoutSidebarLeftExpand24 = requireKlcIconComponent(
  'layout-sidebar-left-expand-24',
)
export const IconLayoutSidebarRightExpand24 = requireKlcIconComponent(
  'layout-sidebar-right-expand-24',
)
export const IconMenu2 = requireKlcIconComponent('menu-2')
export const IconDots = requireKlcIconComponent('dots')

// ── 高频操作与通用控件 ──────────────────────────────────────────────────
export const IconSearch = requireKlcIconComponent('search')
export const IconPlus = requireKlcIconComponent('plus')
export const IconMinus = requireKlcIconComponent('minus')
export const IconMinusVertical = requireKlcIconComponent('minus-vertical')
export const IconX = requireKlcIconComponent('x')
export const IconCheck = requireKlcIconComponent('check')
export const IconCopy = requireKlcIconComponent('copy')
export const IconCopyPlus = requireKlcIconComponent('copy-plus')
export const IconClipboard = requireKlcIconComponent('clipboard')
export const IconCut = requireKlcIconComponent('cut')
export const IconDownload = requireKlcIconComponent('download')
export const IconDeviceFloppy = requireKlcIconComponent('device-floppy')
export const IconRefresh = requireKlcIconComponent('refresh')
export const IconSettings = requireKlcIconComponent('settings')
export const IconSettings24 = requireKlcIconComponent('settings-24')
export const IconAdjustmentsHorizontal = requireKlcIconComponent('adjustments-horizontal')
export const IconTool = requireKlcIconComponent('tool')
export const IconLink = requireKlcIconComponent('link')
export const IconStar = requireKlcIconComponent('star')
export const IconStarFilled = requireKlcIconComponent('star-filled')
export const IconEye = requireKlcIconComponent('eye')
export const IconEyeOff = requireKlcIconComponent('eye-off')
export const IconEye24 = requireKlcIconComponent('eye-24')
export const IconEyeOff24 = requireKlcIconComponent('eye-off-24')
export const IconTrash = requireKlcIconComponent('trash')
export const IconTrash24 = requireKlcIconComponent('trash-24')
export const IconListDetails = requireKlcIconComponent('list-details')
export const IconTarget = requireKlcIconComponent('target')
export const IconCrosshair = requireKlcIconComponent('crosshair')
export const IconChartLine = requireKlcIconComponent('chart-line')
export const IconChartArrowsVertical = requireKlcIconComponent('chart-arrows-vertical')

// ── 绘图游标、图表形态与工具栏控制 ──────────────────────────────────────
export const IconPointer = requireKlcIconComponent('cursor')
export const IconMarquee2 = requireKlcIconComponent('box-select')
export const IconRangeSelect = requireKlcIconComponent('range-select')
export const IconMagnet = requireKlcIconComponent('magnet')
export const IconMagnetFilled = requireKlcIconComponent('magnet-filled')
export const IconMagnetOff = requireKlcIconComponent('magnet-off')
export const IconPencil = requireKlcIconComponent('pencil')
export const IconLock = requireKlcIconComponent('lock')
export const IconLockOpen = requireKlcIconComponent('lock-open')
export const IconEraser = requireKlcIconComponent('eraser')
export const IconArrowBackUp = requireKlcIconComponent('arrow-back-up')
export const IconArrowForwardUp = requireKlcIconComponent('arrow-forward-up')
export const IconMathFunction = requireKlcIconComponent('math-function')
export const IconMathFunction24 = requireKlcIconComponent('math-function-24')
export const IconReplay = requireKlcIconComponent('replay')
export const IconRewindBackward10 = requireKlcIconComponent('replay')
export const IconCamera = requireKlcIconComponent('camera')
export const IconCalendarSearch = requireKlcIconComponent('calendar-search')
export const IconLayoutGrid = requireKlcIconComponent('layout-grid')
export const IconTemplate = requireKlcIconComponent('template')
export const IconCandlestick = requireKlcIconComponent('candlestick')
export const IconHollowCandlestick = requireKlcIconComponent('hollow-candlestick')
export const IconHeikinAshi = requireKlcIconComponent('heikin-ashi')
export const IconRenko = requireKlcIconComponent('renko')
export const IconLineBreak = requireKlcIconComponent('line-break')
export const IconOhlcBar = requireKlcIconComponent('ohlc-bar')
export const IconHighLow = requireKlcIconComponent('high-low')
export const IconLineChart = requireKlcIconComponent('line')
export const IconAreaChart = requireKlcIconComponent('area')
export const IconFootprint = requireKlcIconComponent('footprint')
export const IconProfileVrvp = requireKlcIconComponent('profile-vrvp')
export const IconProfileSvp = requireKlcIconComponent('profile-svp')
export const IconProfileTpo = requireKlcIconComponent('profile-tpo')
export const IconProfileOff = requireKlcIconComponent('profile-off')
export const IconAngle = requireKlcIconComponent('angle')
export const IconEqual = requireKlcIconComponent('equal')
export const IconChartDots3 = requireKlcIconComponent('chart-dots-3')
export const IconShape = requireKlcIconComponent('shape')

// ── 右侧边舱入口（24×24 原生） ──────────────────────────────────────────
export const IconSparkles = requireKlcIconComponent('sparkles')
export const IconBell = requireKlcIconComponent('bell')
export const IconBellPlus = requireKlcIconComponent('bell-plus')
export const IconBookmark = requireKlcIconComponent('bookmark')
export const IconBookmark24 = requireKlcIconComponent('bookmark-24')
export const IconBookmarks = requireKlcIconComponent('bookmarks')
export const IconBook2 = requireKlcIconComponent('book-2')
export const IconStack2 = requireKlcIconComponent('stack-2')
export const IconCalendar = requireKlcIconComponent('calendar')
export const IconRadar2 = requireKlcIconComponent('radar-2')
export const IconChartTreemap = requireKlcIconComponent('chart-treemap')
export const IconStrategyCurve = requireKlcIconComponent('strategy-curve')

// ── 脚本编辑器、排版与回放传输 ──────────────────────────────────────────
export const IconCode = requireKlcIconComponent('code')
export const IconCode24 = requireKlcIconComponent('code-24')
export const IconFileCode = requireKlcIconComponent('file-code')
export const IconFolder = requireKlcIconComponent('folder')
export const IconFolderOpen = requireKlcIconComponent('folder-open')
export const IconTerminal = requireKlcIconComponent('terminal')
export const IconCommand = requireKlcIconComponent('command')
export const IconCommand24 = requireKlcIconComponent('command-24')
export const IconKeyboard = requireKlcIconComponent('keyboard')
export const IconBrain = requireKlcIconComponent('brain')
export const IconAlignLeft = requireKlcIconComponent('align-left')
export const IconAlignCenter = requireKlcIconComponent('align-center')
export const IconAlignRight = requireKlcIconComponent('align-right')
export const IconAlignJustified = requireKlcIconComponent('align-justified')
export const IconPlayerPlay = requireKlcIconComponent('player-play')
export const IconPlayerPause = requireKlcIconComponent('player-pause')
export const IconPlayerStopFilled = requireKlcIconComponent('player-stop-filled')
export const IconPlayerSkipForward = requireKlcIconComponent('player-skip-forward')
export const IconPlayerTrackNext = requireKlcIconComponent('player-track-next')
export const IconStepBack = requireKlcIconComponent('step-back')
export const IconBrandGithub = requireKlcIconComponent('brand-github')
export const IconBrandGithub24 = requireKlcIconComponent('brand-github-24')

// ── 市场状态、情绪因子与外观主题 ────────────────────────────────────────
export const IconInfoCircle = requireKlcIconComponent('info-circle')
export const IconHelpCircle = requireKlcIconComponent('help-circle')
export const IconHelp = requireKlcIconComponent('help')
export const IconAlertTriangle = requireKlcIconComponent('alert-triangle')
export const IconAlertCircle = requireKlcIconComponent('alert-circle')
export const IconShield = requireKlcIconComponent('shield')
export const IconShieldCheck = requireKlcIconComponent('shield-check')
export const IconClock = requireKlcIconComponent('clock')
export const IconLoader2 = requireKlcIconComponent('loader-2')
export const IconTrendingUp = requireKlcIconComponent('trending-up')
export const IconTrendingDown = requireKlcIconComponent('trending-down')
export const IconFlame = requireKlcIconComponent('flame')
export const IconBolt = requireKlcIconComponent('bolt')
export const IconSun = requireKlcIconComponent('sun')
export const IconMoon = requireKlcIconComponent('moon')
export const IconDeviceDesktop = requireKlcIconComponent('device-desktop')

// ── 底部菜单：无文字图标栏 ──────────────────────────────────────────────
export const IconDockIndicators = requireKlcIconComponent('dock-indicators')
export const IconDockDrawings = requireKlcIconComponent('dock-drawings')
export const IconDockMore = requireKlcIconComponent('dock-more')
export const IconDockSettings = requireKlcIconComponent('dock-settings')

// ── 设置导航 ────────────────────────────────────────────────────────────
export const IconDataSource = requireKlcIconComponent('data-source')
export const IconCache = requireKlcIconComponent('cache')
export const IconTheme = requireKlcIconComponent('theme')
export const IconPalette = requireKlcIconComponent('palette')
export const IconGauge = requireKlcIconComponent('gauge')
