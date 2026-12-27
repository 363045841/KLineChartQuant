/** 指标选择器目录投影：系统脚本归入「指标」，用户脚本归入「用户自定义脚本」。 */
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
import { useIndicatorSelectorModel } from '../useIndicatorSelectorModel.js'

/** 系统内置脚本文档。 */
const BUILTIN_SOURCE = `defineIndicator({ version: 2, name: 'SystemScript', position: Position.sub,
  onBar() { plot.Line(close, 'close') } })`

describe('指标 Navigators 分组', () => {
  let service: ScriptService
  const definitions = createDefinitionRegistry()

  beforeEach(async () => {
    service = await createTestScriptService([], { definitions, builtinSources: [BUILTIN_SOURCE] })
  })

  afterAll(() => service?.dispose())

  it('内置脚本归入「指标」，不进入「用户自定义脚本」', () => {
    const scope = effectScope()
    const available = scope.run(() => coreSignalToVueRef(createIndicatorCatalog(definitions)))!
    const model = scope.run(() =>
      useIndicatorSelectorModel(ref<ChartController | null>(null), available, ref(true)),
    )!
    const systemScriptId = available.value.find((item) => item.name === 'SystemScript')?.id
    expect(systemScriptId).toBeDefined()

    const pages = model.groups.value[0]!.pages
    const indicators = pages.find((page) => page.id === 'indicators')!
    const scripts = pages.find((page) => page.id === 'scripts')!
    expect(indicators.items.map((item) => item.id)).toContain(systemScriptId)
    expect(scripts.items.map((item) => item.id)).not.toContain(systemScriptId)
    scope.stop()
  })
})
