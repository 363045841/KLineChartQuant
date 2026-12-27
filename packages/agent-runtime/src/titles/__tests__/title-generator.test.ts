// 标题生成器测试：跟随运行模型与固定模型的路由、提示词参数和输出清洗。
import { createModels, fauxAssistantMessage, fauxProvider } from '@earendil-works/pi-ai'
import { describe, expect, it } from 'vitest'
import type { AgentSettingsDocument } from '../../host/settings.js'
import { parseAgentSettingsDocument } from '../../host/impl/agent-settings.js'
import type { AgentRunPlan } from '../../pi/types.js'
import { createTitleGenerator } from '../impl/create-title-generator.js'

const baseUrl = 'https://provider.example.test/v1'

/** 构造一份带可用模型与固定标题模型选择的设置文档。 */
function fixedTitleDocument(): AgentSettingsDocument {
  return parseAgentSettingsDocument({
    version: 9,
    revision: 1,
    providers: [
      {
        id: 'pf_main',
        name: 'Main',
        apiKey: 'title-secret',
        connectionRevision: 1,
        connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-completions' },
        models: [
          { id: 'cheap', name: 'Cheap', maxOutputTokens: 2_048, reasoningEfforts: [] },
        ],
        disabledModelIds: [],
      },
    ],
    titleModel: { kind: 'fixed', providerId: 'pf_main', modelId: 'cheap' },
    disabledTools: [],
    webSearchSelection: { kind: 'any' },
    webSearchProviders: [],
  })
}

describe('createTitleGenerator', () => {
  it('follows the run plan model and normalizes the generated title', async () => {
    const faux = fauxProvider()
    const models = createModels()
    models.setProvider(faux.provider)
    let capturedOptions: Parameters<typeof faux.provider.streamSimple>[2]
    let capturedSystem: string | undefined
    faux.setResponses([
      (context, options) => {
        capturedOptions = options
        const system = context.messages.find((message) => message.role === 'system')
        capturedSystem = system && typeof system.content === 'string' ? system.content : undefined
        return fauxAssistantMessage('"Bitcoin trend"')
      },
    ])
    const plan: AgentRunPlan = {
      models,
      model: faux.getModel(),
      tools: [],
      mode: 'plan',
      streamOptions: { fetch: async () => new Response('', { status: 500 }) },
    }
    const generator = createTitleGenerator({
      settings: {
        read: async () =>
          parseAgentSettingsDocument({
            version: 9,
            revision: 1,
            providers: [],
            titleModel: { kind: 'session' },
            disabledTools: [],
            webSearchSelection: { kind: 'any' },
            webSearchProviders: [],
          }),
      },
      support: {
        completeText: async () => {
          throw new Error('fixed model must not be called')
        },
      },
      now: () => 100,
    })
    await expect(
      generator.generate({ plan, prompt: '分析 BTC', answer: 'BTC 正在震荡' }),
    ).resolves.toBe('Bitcoin trend')
    expect(capturedOptions?.maxTokens).toBe(256)
    expect(capturedOptions?.temperature).toBe(0.2)
    expect(capturedOptions?.reasoning).toBeUndefined()
    expect(capturedSystem).toContain('Reply with only the title')
  })

  it('uses the fixed title model from the provider pool with its own credential', async () => {
    const document = fixedTitleDocument()
    const calls: Array<{
      modelId: string
      apiKey: string
      temperature?: number
      maxTokens?: number
    }> = []
    const generator = createTitleGenerator({
      settings: { read: async () => document },
      support: {
        completeText: async (input) => {
          calls.push({
            modelId: input.settings.modelId,
            apiKey: input.apiKey,
            temperature: input.temperature,
            maxTokens: input.maxTokens,
          })
          return "'Fixed model title'"
        },
      },
    })
    const faux = fauxProvider()
    const models = createModels()
    models.setProvider(faux.provider)
    const plan: AgentRunPlan = { models, model: faux.getModel(), tools: [], mode: 'build' }
    await expect(
      generator.generate({ plan, prompt: '分析 BTC', answer: 'BTC 正在震荡' }),
    ).resolves.toBe('Fixed model title')
    expect(calls).toEqual([
      { modelId: 'cheap', apiKey: 'title-secret', temperature: 0.2, maxTokens: 256 },
    ])
  })
})
