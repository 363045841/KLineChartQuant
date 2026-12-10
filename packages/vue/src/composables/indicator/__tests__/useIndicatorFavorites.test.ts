/** 选择器分区：内置脚本可声明 panelSection 归入用户自定义脚本。 */
import 'fake-indexeddb/auto'

import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import {
  type ChartController,
  createIndicatorCatalog,
} from '@363045841yyt/klinechart-core/controllers'
import type { ScriptService } from '@363045841yyt/klinechart-script-chart'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { effectScope, ref } from 'vue'

import { coreSignalToVueRef } from '../../../utils/signalBridge.js'
import { createTestScriptService } from '../../__tests__/helpers/createTestScriptService.js'
import { INDICATOR_SELECTOR_SECTIONS, useIndicatorFavorites } from '../useIndicatorFavorites.js'

/** 内置脚本源码：声明 panelSection 与不声明各一条。 */
const SOURCES = [
  `defineIndicator({ version: 2, name: 'PanelSectionScript', position: Position.sub, panelSection: 'scripts',
    onBar() { plot.Line(close, 'close') } })`,
  `defineIndicator({ version: 2, name: 'PlainBuiltinScript', position: Position.sub,
    onBar() { plot.Line(close, 'close') } })`,
]

describe('选择器分区按 panelSection 归类内置脚本', () => {
  let service: ScriptService
  const definitions = createDefinitionRegistry()

  beforeEach(async () => {
    service = await createTestScriptService([], { definitions, builtinSources: SOURCES })
  })

  afterAll(() => service?.dispose())

  it('声明 scripts 的内置脚本只出现在用户自定义脚本分区', () => {
    const scope = effectScope()
    const available = scope.run(() => coreSignalToVueRef(createIndicatorCatalog(definitions)))!
    const groups = scope.run(
      () => useIndicatorFavorites(ref<ChartController | null>(null), available),
    )!
    const idOf = (label: string) =>
      groups.filteredIndicators.value.find((item) => item.name === label)?.id
    const scriptsSection = INDICATOR_SELECTOR_SECTIONS.scripts

    const indicatorIds = new Set(groups.filteredIndicators.value.map((item) => item.id))
    expect(indicatorIds.has(idOf('PanelSectionScript')!)).toBe(false)
    expect(indicatorIds.has(idOf('PlainBuiltinScript')!)).toBe(true)

    groups.section.value = scriptsSection
    const scriptIds = new Set(groups.filteredIndicators.value.map((item) => item.id))
    expect(scriptIds.has(idOf('PanelSectionScript')!)).toBe(true)
    expect(scriptIds.has(idOf('PlainBuiltinScript')!)).toBe(false)
    scope.stop()
  })
})
