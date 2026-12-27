/**
 * 图表内置命令目录。每条命令的 run 直接调用 controller 上、与 Agent 工具相同的
 * 动作，不另起实现。目录本身不依赖 Vue 响应式，只通过 host 拿当前 controller。
 */
import type { CommandDef } from '@363045841yyt/klinechart-core'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import {
  IconArrowBackUp as IconTablerArrowBackUp,
  IconArrowForwardUp as IconTablerArrowForwardUp,
  IconCamera as IconTablerCamera,
  IconChevronLeft as IconTablerChevronLeft,
  IconChevronRight as IconTablerChevronRight,
  IconChevronsRight as IconTablerChevronsRight,
  IconClipboard as IconTablerClipboard,
  IconCommand as IconTablerCommand,
  IconCopy as IconTablerCopy,
  IconCopyPlus as IconTablerCopyPlus,
  IconMaximize as IconTablerMaximize,
  IconMinus as IconTablerMinus,
  IconPlus as IconTablerPlus,
  IconRefresh as IconTablerRefresh,
  IconSettings as IconTablerSettings,
} from '@vue-src/icons/index.js'
import type { Component } from 'vue'
import { type ChartScreenshotAction, chartScreenshotActions } from '../chart/useChartScreenshot.js'

/** 命令 id 到功能图标的映射；快捷键设置等界面据此展示命令图标。 */
export const CHART_COMMAND_ICONS: Readonly<Record<string, Component>> = {
  'palette.open': IconTablerCommand,
  'chart.snapshot': IconTablerCamera,
  'settings.open': IconTablerSettings,
  'drawing.undo': IconTablerArrowBackUp,
  'drawing.redo': IconTablerArrowForwardUp,
  'drawing.copy': IconTablerCopy,
  'drawing.paste': IconTablerClipboard,
  'drawing.clone': IconTablerCopyPlus,
  'view.zoomIn': IconTablerPlus,
  'view.zoomOut': IconTablerMinus,
  'view.moveLeft': IconTablerChevronLeft,
  'view.moveRight': IconTablerChevronRight,
  'view.scrollToLatest': IconTablerChevronsRight,
  'view.reset': IconTablerRefresh,
  'view.fullscreen': IconTablerMaximize,
}

/** 命令目录只读取视图动作和绘图历史/剪贴板状态。 */
export type ChartCommandController = Pick<
  ChartController,
  | 'zoomIn'
  | 'zoomOut'
  | 'scrollByBars'
  | 'canScrollToLatest'
  | 'scrollToRight'
  | 'resetChart'
  | 'canUndoDrawing'
  | 'undoDrawing'
  | 'canRedoDrawing'
  | 'redoDrawing'
  | 'selectedDrawingIds'
  | 'copyDrawingsToClipboard'
  | 'pasteDrawings'
  | 'hasDrawingClipboard'
  | 'copyDrawings'
>

/** 命令目录需要的宿主能力。 */
export interface ChartCommandHost {
  /** 当前图表的 controller；未就绪返回 null。 */
  readonly controller: () => ChartCommandController | null
  /** 打开/关闭命令面板（⌘K 命令的动作）。 */
  openPalette(): void
  /** 切换宿主提供的全屏状态。 */
  toggleFullscreen(): void
  /** 当前宿主是否支持全屏切换，用于禁用不可用入口。 */
  fullscreenSupported(): boolean
  /** 打开图表设置对话框。 */
  openSettings(): void
  /** 按截图动作导出图表图片（下载或复制到剪贴板）。 */
  screenshot(action: ChartScreenshotAction): void
}

/**
 * 生成图表命令全集。
 *
 * @param host - 宿主能力
 * @returns 命令定义数组
 */
export function createChartCommands(host: ChartCommandHost): CommandDef[] {
  const controller = host.controller
  return [
    {
      id: 'palette.open',
      group: 'general',
      title: { zh: '命令面板', en: 'Command palette' },
      keywords: ['search', 'command', '搜索'],
      shortcut: 'Mod+K',
      scope: 'global',
      allowInEditable: true,
      palette: false,
      run: host.openPalette,
    },
    {
      id: 'chart.snapshot',
      group: 'general',
      title: { zh: '截图', en: 'Take snapshot' },
      keywords: ['snapshot', 'screenshot', '截图', '导出图片'],
      shortcut: 'Alt+S',
      run: () => host.screenshot(chartScreenshotActions.download),
    },
    {
      id: 'settings.open',
      group: 'settings',
      title: { zh: '打开设置', en: 'Open settings' },
      keywords: ['settings', 'preferences', '设置'],
      shortcut: 'Mod+,',
      scope: 'global',
      allowInEditable: true,
      run: host.openSettings,
    },
    {
      id: 'view.zoomIn',
      group: 'view',
      title: { zh: '放大', en: 'Zoom in' },
      keywords: ['zoom', 'in', '放大'],
      shortcut: 'Mod+ArrowUp',
      when: () => controller() !== null,
      run: () => controller()?.zoomIn(),
    },
    {
      id: 'view.zoomOut',
      group: 'view',
      title: { zh: '缩小', en: 'Zoom out' },
      keywords: ['zoom', 'out', '缩小'],
      shortcut: 'Mod+ArrowDown',
      when: () => controller() !== null,
      run: () => controller()?.zoomOut(),
    },
    {
      id: 'view.moveLeft',
      group: 'view',
      title: { zh: '左移一根 K 线', en: 'Move chart one bar left' },
      keywords: ['scroll', 'left', 'previous', '左移', '上一根'],
      shortcut: 'ArrowLeft',
      when: () => controller() !== null,
      run: () => controller()?.scrollByBars(-1),
    },
    {
      id: 'view.moveRight',
      group: 'view',
      title: { zh: '右移一根 K 线', en: 'Move chart one bar right' },
      keywords: ['scroll', 'right', 'next', '右移', '下一根'],
      shortcut: 'ArrowRight',
      when: () => controller() !== null,
      run: () => controller()?.scrollByBars(1),
    },
    {
      id: 'view.scrollToLatest',
      group: 'view',
      title: { zh: '回到最新', en: 'Scroll to latest' },
      keywords: ['latest', 'realtime', '回到最新', '最新'],
      when: () => controller()?.canScrollToLatest.peek() === true,
      run: () => controller()?.scrollToRight(),
    },
    {
      id: 'view.reset',
      group: 'view',
      title: { zh: '重置图表', en: 'Reset chart' },
      keywords: ['reset', 'default', '重置', '默认视图'],
      shortcut: 'Alt+R',
      when: () => controller() !== null,
      run: () => controller()?.resetChart(),
    },
    {
      id: 'view.fullscreen',
      group: 'view',
      title: { zh: '全屏', en: 'Fullscreen' },
      keywords: ['fullscreen', '全屏'],
      shortcut: 'Shift+F',
      when: () => host.fullscreenSupported(),
      run: host.toggleFullscreen,
    },
    {
      id: 'drawing.undo',
      group: 'drawing',
      title: { zh: '撤回', en: 'Undo' },
      keywords: ['undo'],
      shortcut: 'Mod+Z',
      when: () => controller()?.canUndoDrawing.peek() === true,
      run: () => controller()?.undoDrawing(),
    },
    {
      id: 'drawing.redo',
      group: 'drawing',
      title: { zh: '重做', en: 'Redo' },
      keywords: ['redo'],
      shortcut: ['Mod+Shift+Z', 'Mod+Y'],
      when: () => controller()?.canRedoDrawing.peek() === true,
      run: () => controller()?.redoDrawing(),
    },
    {
      id: 'drawing.copy',
      group: 'drawing',
      title: { zh: '复制图元', en: 'Copy drawings' },
      keywords: ['copy', '复制'],
      shortcut: 'Mod+C',
      when: () => (controller()?.selectedDrawingIds.peek().length ?? 0) > 0,
      run: () => {
        const current = controller()
        if (current) current.copyDrawingsToClipboard(current.selectedDrawingIds.peek())
      },
    },
    {
      id: 'drawing.paste',
      group: 'drawing',
      title: { zh: '粘贴图元', en: 'Paste drawings' },
      keywords: ['paste', '粘贴'],
      shortcut: 'Mod+V',
      when: () => controller()?.hasDrawingClipboard.peek() === true,
      run: () => controller()?.pasteDrawings(),
    },
    {
      id: 'drawing.clone',
      group: 'drawing',
      title: { zh: '克隆图元', en: 'Clone drawings' },
      keywords: ['clone', 'duplicate', '克隆'],
      when: () => (controller()?.selectedDrawingIds.peek().length ?? 0) > 0,
      run: () => {
        const current = controller()
        if (current) current.copyDrawings(current.selectedDrawingIds.peek())
      },
    },
  ]
}
