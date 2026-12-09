/** 验证拖动预览和异步警报结果使用同一条投影。 */
import { createCalculationHub, resolveBarsSelection } from '@363045841yyt/klinechart-core'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { PlotCollector } from '@363045841yyt/klinechart-plot-contracts'
import { expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { seriesSelectionKey } from '../../../../../core/src/data/buffer/seriesSelection.js'
import { createMockRenderContext } from '../../../../../core/src/engine/__tests__/helpers/renderTestKit.js'
import { createLocalCalculationKey } from '../../../../../core/src/engine/calculation/index.js'
import { useChartAlerts } from '../useChartAlerts.js'
import { CURRENT, createAlertTestContext, draft } from './helpers/alertTestKit.js'

it('previews without writing and keeps the submitted Y until the asynchronous result is published', async () => {
  const { definitions, registerScript, createBackend } = createAlertTestContext()
  registerScript()
  let release!: () => void
  const resultReady = new Promise<void>((resolve) => {
    release = resolve
  })
  let releaseBatch!: () => void
  const batchReady = new Promise<void>((resolve) => {
    releaseBatch = resolve
  })
  const definitionIdentity = {}
  const hub = createCalculationHub({
    resolveDefinition: (definitionId) => ({
      definitionId,
      identity: definitionIdentity,
      dependency: { kind: 'stateful' },
      async compute(data, inputs) {
        const price = Number(inputs.price)
        if (price === 130) await resultReady
        if (price === 101 && data[0]?.timestamp === 2) await batchReady
        const plots = new PlotCollector({ barCount: data.length })
        plots.onPlot(
          'target',
          data.length - 1,
          {
            value: price,
            color: '#fff',
          },
          'line',
        )
        plots.onAlertBinding('target', { input: 'price', basePrice: 0, pricePerUnit: 1 })
        return { series: plots.collect(), alertReferences: plots.collectAlertReferences() }
      },
    }),
  })
  const { service, dispose } = await createBackend(hub)
  const scope = effectScope()
  try {
    const context = createMockRenderContext({
      pane: {
        // 多轴窗格：警报只绑定价格轴，不依赖“窗格唯一轴”。
        axisIds: ['axis:main:price', 'axis:main:indicator:test'],
        yAxis: { priceToY: (price) => 200 - price, yToPrice: (y) => 200 - y },
      },
    })
    const pricePaneId = createSignal('main')
    const controller = shallowRef({
      pricePaneId,
      useRenderer(layer: Parameters<ChartController['useRenderer']>[0]) {
        layer.paint({ ...context, paneId: 'main', clear: false })
      },
      removeRenderer() {},
    })
    const chart = scope.run(() =>
      useChartAlerts(
        controller,
        () => CURRENT,
        () => service,
        definitions,
        () => undefined,
      ),
    )
    if (!chart) throw new Error('Alert drag scope did not run')
    const update = vi.spyOn(service, 'update')
    const props = draft(CURRENT)
    const rule = service.create(props)
    service.create({ ...props, name: 'Batch peer', inputs: { price: 101 } })
    const key = `${rule.id}:target`
    const overlay = document.createElement('div')
    const line = () => chart.projected.value.find(({ ruleId }) => ruleId === rule.id)
    const identity = resolveBarsSelection(CURRENT, 'original')
    const push = (revision: number) =>
      hub.updateFeed({
        identity,
        dataRevision: revision,
        data: [{ timestamp: revision, open: 100, high: 100, low: 100, close: 100 }],
        timestamps: [revision],
        change: { kind: 'reset', start: 0, revision },
      })
    push(1)
    await vi.waitFor(() =>
      expect(line()).toMatchObject({ top: 100, priceText: '100.00', draggable: true }),
    )

    chart.beginDrag(key, overlay)
    chart.endDrag(0)
    expect(update).not.toHaveBeenCalled()

    chart.beginDrag(key, overlay)
    chart.moveDrag(-10)
    chart.endDrag()
    expect(line()?.priceText).toBe('100.00')
    expect(update).not.toHaveBeenCalled()

    chart.beginDrag(key, overlay)
    chart.moveDrag(-10)
    chart.moveDrag(-20)
    expect(line()?.priceText).toBe('100.00')
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    expect(line()).toMatchObject({ top: 80, priceText: '120.00' })
    expect(service.get(rule.id)?.inputs).toEqual({})
    expect(update).not.toHaveBeenCalled()

    push(2)
    chart.endDrag(-30)
    await nextTick()
    expect(update).toHaveBeenCalledExactlyOnceWith(rule.id, { inputs: { price: 130 } })
    const pendingKey = service.pendingLineKey(rule.id)
    expect(pendingKey).toBeDefined()
    expect(line()).toMatchObject({ top: 70, priceText: '130.00', draggable: false })

    chart.openEditor(rule.id)
    expect(chart.editor.value?.rule.inputs).toEqual({ price: 130 })
    chart.closeEditor()

    release()
    const requestKey = createLocalCalculationKey({
      definitionId: rule.definitionId,
      inputs: { price: 130 },
    })
    await vi.waitFor(() =>
      expect(hub.peek(seriesSelectionKey(identity), requestKey)?.dataRevision).toBe(2),
    )
    service.update(rule.id, { name: 'Renamed while waiting' })
    await nextTick()
    expect(service.pendingLineKey(rule.id)).toBe(pendingKey)
    expect(line()).toMatchObject({ top: 70, priceText: '130.00', draggable: false })

    releaseBatch()
    await vi.waitFor(() =>
      expect(line()).toMatchObject({ top: 70, priceText: '130.00', draggable: true }),
    )
    expect(service.pendingLineKey(rule.id)).toBeUndefined()
  } finally {
    release()
    releaseBatch()
    scope.stop()
    await dispose()
  }
})
