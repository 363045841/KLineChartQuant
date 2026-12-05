/** 警报 UI 测试夹具：脚本注册、假行情会话与规则构造。 */
import { expect } from 'vitest'
import {
  type AlertScriptDefinition,
  type AlertService,
  createAlertCatalog,
  createAlertService,
  createCalculationHub,
  createDefinitionRegistry,
  createMemoryAlertStore,
  type DefinitionRegistry,
  type InstrumentDescriptor,
} from '@363045841yyt/klinechart-core'
import { effectScope, nextTick } from 'vue'

export const SCRIPT_ID = 'PriceCross'

export function instrument(id: string, symbol: string): InstrumentDescriptor {
  return {
    id,
    source: 'test',
    symbol,
    name: symbol,
    instrumentType: 'stock',
    exchange: 'SZ',
    capabilities: {
      bars: { periods: ['1', 'D'], adjustments: ['none'] },
      timeShare: true,
    },
  }
}

export const BTC = instrument('btc', 'BTCUSDT')
export const ETH = instrument('eth', 'ETHUSDT')

/** 规则绑定：品种、周期与复权都已确定。 */
export interface AlertBindingFixture {
  readonly instrument: InstrumentDescriptor
  readonly period: string
  readonly adjust: string
}

export const CURRENT: AlertBindingFixture = { instrument: BTC, period: '1', adjust: 'none' }

/** 一个用例独占的警报夹具：注册表、脚本注册与真实服务。 */
export interface AlertTestContext {
  readonly definitions: DefinitionRegistry
  registerScript(): void
  scriptDefinition(id?: string): AlertScriptDefinition
  createBackend(hub?: ReturnType<typeof createCalculationHub>): Promise<{
    service: AlertService
    dispose(): Promise<void>
  }>
}

/** 创建用例级上下文；每次调用都得到独立的定义注册表与服务。 */
export function createAlertTestContext(): AlertTestContext {
  const definitions = createDefinitionRegistry()

  /** 注册一个警报脚本描述符；目录、规则校验与工作区共用本上下文的注册表。 */
  function registerScript(): void {
    expect(
      definitions.register([
        {
          kind: 'descriptor',
          candidate: { key: SCRIPT_ID, origin: 'third-party', identity: 'native' },
          descriptor: {
            kind: 'alert',
            source: 'script',
            frequency: 'per-bar',
            name: SCRIPT_ID,
            displayName: '价格穿越',
            category: 'sub',
            defaultPaneId: 'sub_alert',
            defaultInputs: { price: 100 },
            inputDefs: { price: { step: 0.01 } },
            info: '收盘价上穿设定价格时触发。',
          },
        },
      ]).failures,
    ).toEqual([])
  }

  /** 目录中的警报脚本定义；必须在 registerScript 之后读取。 */
  function scriptDefinition(id: string = SCRIPT_ID): AlertScriptDefinition {
    const script = createAlertCatalog(definitions)().find((item) => item.id === id)
    if (!script) throw new Error(`Missing alert script fixture: ${id}`)
    return script
  }

  /** 新建真实的警报服务；计算中枢不参与这些 UI 用例。 */
  async function createBackend(hub = createCalculationHub({ resolveDefinition: () => undefined })) {
    const service: AlertService = await createAlertService({
      hub,
      definitions,
      store: createMemoryAlertStore({ maxLogs: 1000 }),
      acquireBars: () => () => {},
      aggregation: () => 'original',
      clock: { now: () => 0 },
      onError: () => {},
    })
    return {
      service,
      async dispose() {
        await service.dispose()
        hub.dispose()
      },
    }
  }

  return { definitions, registerScript, scriptDefinition, createBackend }
}

/** 创建并注册脚本的上下文；组件挂载用例的公共前置。 */
export function createRegisteredAlertTestContext(): AlertTestContext {
  const context = createAlertTestContext()
  context.registerScript()
  return context
}

/** 真实警报服务与 effectScope 的组合夹具；组合式函数在作用域内运行。 */
export interface AlertBackendScope {
  readonly context: AlertTestContext
  readonly service: AlertService
  /** 在 effectScope 内运行组合式函数，并返回其结果。 */
  run<T>(factory: () => T): T
  dispose(): Promise<void>
}

/** 创建真实服务与作用域；用例只声明要运行的组合式函数。 */
export async function createAlertBackendScope(): Promise<AlertBackendScope> {
  const context = createRegisteredAlertTestContext()
  const backend = await context.createBackend()
  const scope = effectScope()
  return {
    context,
    service: backend.service,
    run<T>(factory: () => T): T {
      const result = scope.run(factory)
      if (result === undefined) throw new Error('Alert composable scope did not run')
      return result
    },
    async dispose() {
      scope.stop()
      await backend.dispose()
    },
  }
}

/** 规则草稿；默认使用当前图表品种。 */
export function draft(binding: AlertBindingFixture, name = '价格穿越') {
  return {
    editorKind: 'script' as const,
    name,
    definitionId: SCRIPT_ID,
    inputs: {},
    instrument: binding.instrument,
    period: binding.period,
    adjust: binding.adjust,
    message: '{{message}}',
    channels: ['in-app'] as const,
  }
}

/** 等待 Vue 订阅与计算属性吸收 Core 信号通知。 */
export async function settle(): Promise<void> {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
}
