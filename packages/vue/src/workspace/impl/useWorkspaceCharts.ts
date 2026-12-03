/** 工作区内图表的恢复、订阅与清理；Web 和桌面共用相同的实例生命周期。 */

import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { onBeforeUnmount, watch } from 'vue'
import type { WorkspaceTab, WorkspaceTabPresentation } from '../types.js'
import { tabLabelForSpec } from './workspace-tabs.js'

interface WorkspaceChartsOptions {
  readonly tabs: readonly WorkspaceTab[]
  readonly activeTabId: string
  readonly themeMode?: ChartSettings['theme']
}

interface WorkspaceChartEvents {
  presentation(tabId: string, value: WorkspaceTabPresentation): void
  active(controller: ChartController): void
  theme(theme: 'light' | 'dark'): void
}

/** 绑定标签与图表，关闭标签时立即释放它的所有订阅。 */
export function useWorkspaceCharts(options: WorkspaceChartsOptions, events: WorkspaceChartEvents) {
  const controllers = new Map<string, ChartController>()
  const subscriptions = new Map<string, (() => void)[]>()

  /** 释放某个已关闭或重新就绪的图表订阅。 */
  function release(tabId: string): void {
    for (const stop of subscriptions.get(tabId) ?? []) stop()
    subscriptions.delete(tabId)
    controllers.delete(tabId)
  }

  /** 活动图表决定宿主主题与浏览器标题的数据来源。 */
  function publishActive(): void {
    const controller = controllers.get(options.activeTabId)
    if (!controller) return
    events.active(controller)
    events.theme(controller.theme.peek())
  }

  /** 图表拥有品种选择，标签只订阅用于显示的标题。 */
  function onControllerReady(tabId: string, controller: ChartController): void {
    if (!options.tabs.some((tab) => tab.id === tabId)) return
    release(tabId)
    const syncAppearance = () => {
      if (
        options.themeMode !== undefined &&
        controller.settings.peek().theme !== options.themeMode
      ) {
        controller.updateSettingsFacade({ theme: options.themeMode })
      }
    }
    syncAppearance()
    controllers.set(tabId, controller)
    const syncPresentation = () => {
      const spec = controller.symbols.peek()[0]
      const saved = spec ? null : controller.exportLayout().currentSymbol
      events.presentation(tabId, {
        title: saved?.symbol || tabLabelForSpec(spec ?? null),
        instrument: spec?.instrument,
      })
    }
    subscriptions.set(tabId, [
      controller.settings.subscribe(syncAppearance),
      controller.symbols.subscribe(syncPresentation),
      controller.theme.subscribe(() => {
        if (tabId === options.activeTabId) events.theme(controller.theme.peek())
      }),
    ])
    syncPresentation()
    if (tabId === options.activeTabId) publishActive()
  }

  watch(() => options.activeTabId, publishActive)
  watch(
    () => options.themeMode,
    (theme) => {
      if (theme === undefined) return
      for (const controller of controllers.values()) controller.updateSettingsFacade({ theme })
    },
  )
  watch(
    () => options.tabs,
    (tabs) => {
      const ids = new Set(tabs.map((tab) => tab.id))
      for (const id of controllers.keys()) if (!ids.has(id)) release(id)
    },
  )
  onBeforeUnmount(() => {
    for (const id of controllers.keys()) release(id)
  })
  return { onControllerReady }
}
