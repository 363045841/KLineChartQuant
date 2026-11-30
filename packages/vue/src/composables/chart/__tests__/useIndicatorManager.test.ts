/** 多实例容器不能被首指标的 UI 投影截断，批量写入必须交给 Core 聚合命令。 */

import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import type { IndicatorInstance, PaneSpec } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import { type IndicatorManagerController, useIndicatorManager } from '../useIndicatorManager.js'

/** 指标管理只投影实例与容器，命令由 spy 记录。 */
function createManager() {
  const instances = createSignal<ReadonlyArray<IndicatorInstance>>([
    {
      id: 'a1',
      definitionId: 'A',
      label: 'A',
      paneId: 'merged',
      ordinal: 0,
      params: {},
    },
    {
      id: 'b1',
      definitionId: 'B',
      label: 'B',
      paneId: 'merged',
      ordinal: 1,
      params: {},
    },
    {
      id: 'a2',
      definitionId: 'A',
      label: 'A',
      paneId: 'other',
      ordinal: 0,
      params: {},
    },
  ])
  const layout = createSignal<ReadonlyArray<PaneSpec>>([
    { id: 'merged', ratio: 0.25 },
    { id: 'main', ratio: 0.5 },
    { id: 'other', ratio: 0.25 },
  ])
  const controller = {
    indicators: instances,
    paneLayout: layout,
    loadIndicators: vi.fn(async () => {}),
    addIndicator: vi.fn(() => 'instance'),
    removePane: vi.fn(),
    clearPanes: vi.fn(),
    clearAllIndicators: vi.fn(),
    updateIndicator: vi.fn(),
    reorderPanes: vi.fn(() => true),
    removeIndicatorsByDefinition: vi.fn(),
  } satisfies IndicatorManagerController
  const scope = effectScope()
  const manager = scope.run(() =>
    useIndicatorManager(shallowRef(controller), createDefinitionRegistry()),
  )!
  return { controller, manager, instances, stop: () => scope.stop() }
}

describe('useIndicatorManager pane and instance boundaries', () => {
  it('includes every merged instance and delegates definition removal without removing the pane', async () => {
    const fixture = createManager()
    try {
      expect(fixture.manager.subPanes.value[0]!.instances.map((instance) => instance.id)).toEqual([
        'a1',
        'b1',
      ])
      expect(fixture.manager.activeIndicators.value).toEqual(['A', 'B'])
      expect(fixture.manager.activeIndicators.value).toEqual(['A', 'B'])
      await fixture.manager.handleIndicatorToggle('A', false)
      expect(fixture.controller.removeIndicatorsByDefinition).toHaveBeenCalledExactlyOnceWith('A')
    } finally {
      fixture.stop()
    }
  })

  it('clears through one aggregate command and swaps pane identities around the main slot', () => {
    const fixture = createManager()
    try {
      fixture.manager.clearAllSubPanes()
      expect(fixture.controller.clearPanes).toHaveBeenCalledOnce()
      fixture.manager.moveSubPane('merged', 'down')
      expect(fixture.controller.reorderPanes).toHaveBeenCalledExactlyOnceWith([
        'other',
        'main',
        'merged',
      ])
    } finally {
      fixture.stop()
    }
  })
})
