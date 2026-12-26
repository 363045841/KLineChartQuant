/** 指标选择器分区：系统内置脚本归入「指标」，用户脚本归入「用户自定义脚本」。 */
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

/** 系统内置脚本源码。 */
const BUILTIN_SOURCE = `defineIndicator({ version: 2, name: 'SystemScript', position: Position.sub,
  onBar() { plot.Line(close, 'close') } })`

describe('指标选择器分区', () => {
  let service: ScriptService
  const definitions = createDefinitionRegistry()

  beforeEach(async () => {
    service = await createTestScriptService([], { definitions, builtinSources: [BUILTIN_SOURCE] })
  })

  afterAll(() => service?.dispose())

  it('内置脚本归入指标分区，不进入用户自定义脚本分区', () => {
    const scope = effectScope()
    const available = scope.run(() => coreSignalToVueRef(createIndicatorCatalog(definitions)))!
    const groups = scope.run(
      () => useIndicatorFavorites(ref<ChartController | null>(null), available),
    )!
    const systemScriptId = available.value.find((item) => item.name === 'SystemScript')?.id
    expect(systemScriptId).toBeDefined()

    expect(groups.filteredIndicators.value.map((item) => item.id)).toContain(systemScriptId)
    groups.section.value = INDICATOR_SELECTOR_SECTIONS.scripts
    expect(groups.filteredIndicators.value.map((item) => item.id)).not.toContain(systemScriptId)
    scope.stop()
  })
})
