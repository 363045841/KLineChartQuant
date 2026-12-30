// 设置文档解析、Provider 模型同步、全局模型选择与网络搜索设置的宿主 API 契约。
import { describe, expect, it, vi } from 'vitest'
import type { ProviderConnectionDraftInput, ProviderSnapshot } from '../contracts/provider.js'
import type { WebSearchProviderSnapshot, WebSearchSelection } from '../contracts/web-search.js'
import {
  createEmptyAgentSettingsDocument,
  parseAgentSettingsDocument,
  projectProviderSettings,
} from '../host/impl/agent-settings.js'
import { WEB_SEARCH_PROVIDERS } from '../search/web-search-providers.js'
import { createHostClient, providerSettingsDocument } from '../testing/host-client.js'

const baseUrl = 'https://provider.example.test/v1'
const connection: ProviderConnectionDraftInput = {
  baseUrl,
  headers: {},
  protocol: 'openai-completions',
}

/** 远端目录里的模型条目形状，允许携带思考强度声明。 */
interface CatalogModel {
  readonly id: string
  readonly name: string
  readonly reasoning?: {
    readonly supported_efforts: readonly string[]
    readonly default_effort?: string
  }
  readonly architecture?: { readonly input_modalities: readonly string[] }
  readonly input_modalities?: readonly string[]
}

/** 读取快照中的提供商，缺失时直接失败。 */
function providerOf(snapshot: ProviderSnapshot, providerId: string) {
  const provider = snapshot.providers.find((entry) => entry.id === providerId)
  if (!provider) throw new Error('missing provider')
  return provider
}

/** 按注册表构造搜索提供商快照；只声明与目录元数据不同的凭据状态与选择。 */
function expectedWebSearchSnapshot(
  configured: readonly string[] = [],
  selection: WebSearchSelection = { kind: 'any' },
): WebSearchProviderSnapshot {
  return {
    providers: WEB_SEARCH_PROVIDERS.map((provider) => ({
      id: provider.id,
      name: provider.name,
      apiKeyUrl: provider.apiKeyUrl,
      apiKeyRequired: provider.apiKeyRequired,
      apiKeyConfigured: configured.includes(provider.id),
    })),
    selection,
  }
}

/** 构造只响应 `/models` 的 Provider fetch。 */
function catalogFetch(models: readonly CatalogModel[]) {
  return vi.fn<typeof globalThis.fetch>(async (input) => {
    if (String(input).endsWith('/models')) {
      return new Response(JSON.stringify({ object: 'list', data: models }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response('', { status: 404 })
  })
}

describe('Agent settings document', () => {
  it('starts empty at the current version with any-provider selection', () => {
    expect(parseAgentSettingsDocument(createEmptyAgentSettingsDocument())).toEqual({
      version: 10,
      revision: 0,
      providers: [],
      titleModel: { kind: 'session' },
      disabledTools: [],
      webSearchSelection: { kind: 'any' },
      webSearchProviders: [],
    })
  })

  it('round-trips a complete current-version document', () => {
    const document = {
      version: 10,
      revision: 3,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 2,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              defaultReasoningEffort: 'low',
              inputModalities: ['text'],
            },
            {
              id: 'slow',
              name: 'Slow',
              maxOutputTokens: 8_192,
              reasoningEfforts: [],
              inputModalities: ['text'],
            },
          ],
          disabledModelIds: ['slow'],
        },
      ],
      selectedModel: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModel: { kind: 'fixed', providerId: 'pf_main', modelId: 'fast' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    }
    expect(parseAgentSettingsDocument(document)).toEqual(document)
  })

  it.each([
    { name: 'v7', version: 7 },
    { name: 'v8', version: 8 },
    { name: 'v9', version: 9 },
  ])('migrates a $name document to current version with session title model', ({ version }) => {
    const migrated = parseAgentSettingsDocument({
      version,
      revision: 5,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 3,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          ...(version === 7
            ? {
                enabledModels: [
                  {
                    id: 'fast',
                    name: 'Fast',
                    maxOutputTokens: 8_192,
                    reasoningEfforts: ['low'],
                  },
                ],
              }
            : {
                models: [
                  {
                    id: 'fast',
                    name: 'Fast',
                    maxOutputTokens: 8_192,
                    reasoningEfforts: ['low'],
                  },
                ],
                disabledModelIds: [],
              }),
        },
      ],
      selectedModel: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      ...(version >= 9 ? { titleModel: { kind: 'session' } } : {}),
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    })
    expect(migrated).toEqual({
      version: 10,
      revision: 5,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 3,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              inputModalities: ['text'],
            },
          ],
          disabledModelIds: [],
        },
      ],
      selectedModel: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModel: { kind: 'session' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    })
  })

  it('migrates a v3 profiles document to global providers and Exa search', () => {
    const migrated = parseAgentSettingsDocument({
      version: 3,
      revision: 4,
      profiles: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          active: true,
          connectionRevision: 3,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
            },
          ],
          selectedModelId: 'fast',
          reasoningEffort: 'low',
        },
        {
          id: 'pf_backup',
          name: 'Backup',
          apiKey: 'backup-secret',
          active: false,
          connectionRevision: 1,
          models: [],
          selectedModelId: 'gone',
        },
      ],
      disabledTools: ['web_search'],
      exaApiKey: 'search-key',
    })
    expect(migrated).toEqual({
      version: 10,
      revision: 4,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 3,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              inputModalities: ['text'],
            },
          ],
          disabledModelIds: [],
        },
        {
          id: 'pf_backup',
          name: 'Backup',
          apiKey: 'backup-secret',
          connectionRevision: 1,
          models: [],
          disabledModelIds: [],
        },
      ],
      selectedModel: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModel: { kind: 'session' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    })
  })

  it('treats a v3 selection missing from the pool as unconfigured', () => {
    const migrated = parseAgentSettingsDocument({
      version: 3,
      revision: 1,
      profiles: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          active: true,
          connectionRevision: 1,
          models: [],
          selectedModelId: 'gone',
        },
      ],
      disabledTools: [],
    })
    expect(migrated.selectedModel).toBeUndefined()
    expect(projectProviderSettings(migrated)).toBeUndefined()
  })

  it('migrates legacy v2 documents from modelPool into providers', () => {
    const migrated = parseAgentSettingsDocument(
      {
        version: 2,
        profiles: [
          {
            name: 'main',
            apiKey: 'sk-1',
            active: true,
            connection: { baseUrl, headers: {}, protocol: 'openai-responses' },
            settings: {
              version: 4,
              baseUrl,
              headers: {},
              modelId: 'fast',
              modelName: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              reasoningEffort: 'low',
              protocol: 'openai-responses',
            },
          },
        ],
        modelPool: [
          {
            provider: 'main',
            id: 'fast',
            name: 'Fast',
            contextWindow: 32_768,
            maxOutputTokens: 8_192,
            reasoningEfforts: ['low'],
          },
        ],
        disabledTools: ['web_search'],
      },
      () => 'pf_generated',
    )
    expect(migrated).toEqual({
      version: 10,
      revision: 1,
      providers: [
        {
          id: 'pf_generated',
          name: 'main',
          apiKey: 'sk-1',
          connectionRevision: 1,
          connection: { baseUrl, headers: {}, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              contextWindow: 32_768,
              inputModalities: ['text'],
            },
          ],
          disabledModelIds: [],
        },
      ],
      selectedModel: { providerId: 'pf_generated', modelId: 'fast', reasoningEffort: 'low' },
      titleModel: { kind: 'session' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [],
    })
  })

  const baseDocument = {
    version: 10,
    revision: 0,
    providers: [],
    titleModel: { kind: 'session' },
    disabledTools: [],
    webSearchSelection: { kind: 'any' },
    webSearchProviders: [],
  }
  const minimalProvider = {
    id: 'pf',
    name: 'Main',
    apiKey: 'k',
    connectionRevision: 1,
    models: [],
    disabledModelIds: [],
  }

  it.each([
    { name: '不支持的旧版本', document: { version: 6 } },
    {
      name: '非法的 Provider 名称',
      document: { ...baseDocument, providers: [{ ...minimalProvider, name: '' }] },
    },
    {
      name: '重复的 Provider id',
      document: { ...baseDocument, providers: [minimalProvider, minimalProvider] },
    },
    {
      name: '重复的模型 id',
      document: {
        ...baseDocument,
        providers: [
          {
            ...minimalProvider,
            models: [
              { id: 'fast', name: 'Fast', maxOutputTokens: 8_192, reasoningEfforts: [] },
              { id: 'fast', name: 'Fast 2', maxOutputTokens: 8_192, reasoningEfforts: [] },
            ],
          },
        ],
      },
    },
    {
      name: '黑名单指向不存在的模型',
      document: {
        ...baseDocument,
        providers: [{ ...minimalProvider, disabledModelIds: ['missing'] }],
      },
    },
    {
      name: '黑名单存在重复模型',
      document: {
        ...baseDocument,
        providers: [
          {
            ...minimalProvider,
            models: [{ id: 'fast', name: 'Fast', maxOutputTokens: 8_192, reasoningEfforts: [] }],
            disabledModelIds: ['fast', 'fast'],
          },
        ],
      },
    },
    {
      name: '选中的模型不在模型集合中',
      document: {
        ...baseDocument,
        providers: [minimalProvider],
        selectedModel: { providerId: 'pf', modelId: 'missing' },
      },
    },
    {
      name: '选中的模型已被停用',
      document: {
        ...baseDocument,
        providers: [
          {
            ...minimalProvider,
            models: [{ id: 'fast', name: 'Fast', maxOutputTokens: 8_192, reasoningEfforts: [] }],
            disabledModelIds: ['fast'],
          },
        ],
        selectedModel: { providerId: 'pf', modelId: 'fast' },
      },
    },
    {
      name: '标题总结模型引用未知 Provider',
      document: {
        ...baseDocument,
        titleModel: { kind: 'fixed', providerId: 'missing', modelId: 'fast' },
      },
    },
    {
      name: '标题总结模型引用未知模型',
      document: {
        ...baseDocument,
        providers: [minimalProvider],
        titleModel: { kind: 'fixed', providerId: 'pf', modelId: 'missing' },
      },
    },
    {
      name: '标题总结模型引用已停用模型',
      document: {
        ...baseDocument,
        providers: [
          {
            ...minimalProvider,
            models: [{ id: 'fast', name: 'Fast', maxOutputTokens: 8_192, reasoningEfforts: [] }],
            disabledModelIds: ['fast'],
          },
        ],
        titleModel: { kind: 'fixed', providerId: 'pf', modelId: 'fast' },
      },
    },
    {
      name: '标题总结模型 kind 非法',
      document: { ...baseDocument, titleModel: { kind: 'other' } },
    },
    {
      name: '未知网络搜索提供商凭据',
      document: {
        ...baseDocument,
        webSearchProviders: [{ id: 'missing', apiKey: 'k' }],
      },
    },
    {
      name: '选中需要 Key 但未配置的提供商',
      document: {
        ...baseDocument,
        webSearchSelection: { kind: 'provider', providerId: 'deepseek' },
      },
    },
  ])('rejects invalid settings document: $name', ({ document }) => {
    expect(() => parseAgentSettingsDocument(document)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PAYLOAD' }),
    )
  })

  it('projects runtime settings only when the selected model exists and has a connection', () => {
    const parsed = parseAgentSettingsDocument({
      ...baseDocument,
      providers: [
        {
          ...minimalProvider,
          connection: { baseUrl, headers: {}, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              inputModalities: ['text'],
            },
          ],
        },
      ],
      selectedModel: { providerId: 'pf', modelId: 'fast', reasoningEffort: 'low' },
    })
    expect(projectProviderSettings(parsed)).toMatchObject({
      baseUrl,
      modelId: 'fast',
      modelName: 'Fast',
      reasoningEffort: 'low',
    })
  })
})

describe('ProviderAdmin commands', () => {
  it('creates providers without an active concept and bumps revision once', async () => {
    const pair = await createHostClient()
    const empty = await pair.client.snapshot()
    expect(empty).toMatchObject({
      revision: 0,
      providers: [],
      selectedModel: null,
      titleModel: { kind: 'session' },
    })

    const created = await pair.client.createProvider('Main', connection)
    expect(created.revision).toBe(1)
    expect(created.providers).toEqual([
      expect.objectContaining({
        name: 'Main',
        connection,
        credentialPresent: false,
        models: [],
      }),
    ])
    await expect(pair.client.createProvider('Main', connection)).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    await pair.dispose()
  })

  it('saves provider name and connection together without dropping models', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    const before = providerOf(await pair.client.snapshot(), 'pf_main')
    expect(before.models.map((model) => model.id)).toEqual(['fast'])

    const saved = await pair.client.saveConnection({
      providerId: 'pf_main',
      name: 'Renamed',
      baseUrl: 'https://other.example.test/v1',
      headers: {},
      protocol: 'openai-completions',
    })
    const savedProvider = providerOf(saved, 'pf_main')
    expect(savedProvider.name).toBe('Renamed')
    expect(savedProvider.connectionRevision).toBe(before.connectionRevision + 1)
    expect(savedProvider.models.map((model) => model.id)).toEqual(['fast'])

    const unchanged = await pair.client.saveConnection({
      providerId: 'pf_main',
      name: 'Renamed',
      baseUrl: 'https://other.example.test/v1',
      headers: {},
      protocol: 'openai-completions',
      apiKey: '   ',
    })
    expect(providerOf(unchanged, 'pf_main').connectionRevision).toBe(
      savedProvider.connectionRevision,
    )
    await pair.dispose()
  })

  it('refreshes models as all-enabled, selects a model and validates reasoning effort', async () => {
    const fetch = catalogFetch([
      {
        id: 'fast',
        name: 'Fast',
        reasoning: { supported_efforts: ['low', 'none'], default_effort: 'low' },
      },
      { id: 'slow', name: 'Slow' },
    ])
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch,
    })

    const first = await pair.client.refreshModels('pf_main')
    expect(providerOf(first, 'pf_main').connectionRevision).toBe(1)
    expect(providerOf(first, 'pf_main').models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(providerOf(first, 'pf_main').models.find((model) => model.id === 'fast')).toMatchObject({
      reasoningEfforts: ['low', 'none'],
      defaultReasoningEffort: 'low',
      maxOutputTokens: 16_384,
    })

    const selected = await pair.client.selectModel('pf_main', 'fast')
    expect(selected.selectedModel).toEqual({
      providerId: 'pf_main',
      modelId: 'fast',
      reasoningEffort: 'low',
    })

    const effort = await pair.client.setReasoningEffort('none')
    expect(effort.selectedModel?.reasoningEffort).toBe('none')
    await expect(pair.client.setReasoningEffort('high')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    await expect(pair.client.selectModel('pf_main', 'missing')).rejects.toMatchObject({
      code: 'PROVIDER_MODEL_NOT_FOUND',
    })

    const disabled = await pair.client.setModelEnabled('pf_main', 'fast', false)
    expect(disabled.selectedModel).toBeNull()
    expect(providerOf(disabled, 'pf_main').disabledModelIds).toEqual(['fast'])
    await expect(pair.client.selectModel('pf_main', 'fast')).rejects.toMatchObject({
      code: 'PROVIDER_MODEL_NOT_FOUND',
    })
    await expect(pair.client.setModelEnabled('pf_main', 'missing', false)).rejects.toMatchObject({
      code: 'PROVIDER_MODEL_NOT_FOUND',
    })

    const enabled = await pair.client.setModelEnabled('pf_main', 'fast', true)
    expect(providerOf(enabled, 'pf_main').disabledModelIds).toEqual([])
    const selectedAgain = await pair.client.selectModel('pf_main', 'fast')
    expect(selectedAgain.selectedModel?.modelId).toBe('fast')
    await pair.dispose()
  })

  it('declares model input modalities explicitly and validates the declaration', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    const declared = await pair.client.setModelInputModalities('pf_main', 'fast', ['text', 'image'])
    expect(providerOf(declared, 'pf_main').models[0]?.inputModalities).toEqual(['text', 'image'])

    await expect(
      pair.client.setModelInputModalities('pf_main', 'missing', ['text', 'image']),
    ).rejects.toMatchObject({ code: 'PROVIDER_MODEL_NOT_FOUND' })
    for (const invalid of [[], ['image'], ['text', 'text']] as const) {
      await expect(
        pair.client.setModelInputModalities('pf_main', 'fast', [...invalid]),
      ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })
    }
    expect(providerOf(await pair.client.snapshot(), 'pf_main').models[0]?.inputModalities).toEqual([
      'text',
      'image',
    ])
    await pair.dispose()
  })

  it('refreshes declared input modalities and preserves manual declarations when undeclared', async () => {
    const catalogModels: CatalogModel[] = [
      { id: 'fast', name: 'Fast', architecture: { input_modalities: ['text', 'image', 'file'] } },
      { id: 'slow', name: 'Slow' },
    ]
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [
          { id: 'fast', name: 'Fast' },
          { id: 'slow', name: 'Slow', inputModalities: ['text', 'image'] },
        ],
      }),
      fetch: catalogFetch(catalogModels),
    })
    const refreshed = await pair.client.refreshModels('pf_main')
    expect(
      providerOf(refreshed, 'pf_main').models.map((model) => [model.id, model.inputModalities]),
    ).toEqual([
      ['fast', ['text', 'image']],
      ['slow', ['text', 'image']],
    ])

    catalogModels.splice(
      0,
      catalogModels.length,
      { id: 'fast', name: 'Fast', input_modalities: ['text'] },
      { id: 'slow', name: 'Slow' },
    )
    const second = await pair.client.refreshModels('pf_main')
    expect(
      providerOf(second, 'pf_main').models.map((model) => [model.id, model.inputModalities]),
    ).toEqual([
      ['fast', ['text']],
      ['slow', ['text', 'image']],
    ])
    await pair.dispose()
  })

  it('selects a title summarization model from the model pool and guards referenced models', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    await pair.client.createProvider('Second', connection)
    const selected = await pair.client.selectTitleModel({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })
    expect(selected.titleModel).toEqual({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })
    await expect(pair.client.setModelEnabled('pf_main', 'fast', false)).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    await expect(pair.client.deleteProvider('pf_main')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    expect((await pair.client.snapshot()).providers.map((provider) => provider.name)).toEqual([
      'Default',
      'Second',
    ])

    await expect(
      pair.client.selectTitleModel({
        kind: 'fixed',
        providerId: 'pf_main',
        modelId: 'missing',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })
    const session = await pair.client.selectTitleModel({ kind: 'session' })
    expect(session.titleModel).toEqual({ kind: 'session' })
    const disabled = await pair.client.setModelEnabled('pf_main', 'fast', false)
    expect(providerOf(disabled, 'pf_main').disabledModelIds).toEqual(['fast'])
    await pair.dispose()
  })

  it('deleting a provider clears its selected model and keeps other providers', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    await pair.client.createProvider('Second', connection)
    await pair.client.selectModel('pf_main', 'fast')
    const deleted = await pair.client.deleteProvider('pf_main')
    expect(deleted.providers).toHaveLength(1)
    expect(deleted.providers[0]?.name).toBe('Second')
    expect(deleted.selectedModel).toBeNull()
    await pair.dispose()
  })

  it('refreshes models every call, replacing the set and dropping absent models and their state', async () => {
    const catalogModels: CatalogModel[] = [
      { id: 'fast', name: 'Fast' },
      { id: 'slow', name: 'Slow' },
    ]
    const fetch = catalogFetch(catalogModels)
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [
          { id: 'stale', name: 'Stale' },
          { id: 'fast', name: 'Fast' },
        ],
      }),
      fetch,
    })
    await pair.client.selectModel('pf_main', 'stale')
    await pair.client.setModelEnabled('pf_main', 'fast', false)

    const first = await pair.client.refreshModels('pf_main')
    expect(providerOf(first, 'pf_main').models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(providerOf(first, 'pf_main').disabledModelIds).toEqual(['fast'])
    expect(first.selectedModel).toBeNull()

    await pair.client.setModelEnabled('pf_main', 'slow', false)
    catalogModels.splice(
      0,
      catalogModels.length,
      { id: 'slow', name: 'Slow' },
      { id: 'medium', name: 'Medium' },
    )
    const second = await pair.client.refreshModels('pf_main')
    expect(providerOf(second, 'pf_main').models.map((model) => model.id)).toEqual([
      'medium',
      'slow',
    ])
    expect(providerOf(second, 'pf_main').disabledModelIds).toEqual(['slow'])
    expect(fetch).toHaveBeenCalledTimes(2)
    await pair.dispose()
  })

  it('clears selection for a removed model and rejects removing a fixed title model', async () => {
    const catalogModels: CatalogModel[] = [
      { id: 'fast', name: 'Fast' },
      { id: 'slow', name: 'Slow' },
    ]
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [
          { id: 'fast', name: 'Fast' },
          { id: 'slow', name: 'Slow' },
        ],
      }),
      fetch: catalogFetch(catalogModels),
    })
    await pair.client.selectModel('pf_main', 'fast')
    catalogModels.splice(0, catalogModels.length, { id: 'slow', name: 'Slow' })
    const cleared = await pair.client.refreshModels('pf_main')
    expect(providerOf(cleared, 'pf_main').models.map((model) => model.id)).toEqual(['slow'])
    expect(cleared.selectedModel).toBeNull()

    await pair.client.selectModel('pf_main', 'slow')
    await pair.client.selectTitleModel({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'slow',
    })
    catalogModels.splice(0, catalogModels.length, { id: 'fast', name: 'Fast' })
    await expect(pair.client.refreshModels('pf_main')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    expect(
      providerOf(await pair.client.snapshot(), 'pf_main').models.map((model) => model.id),
    ).toEqual(['slow'])
    await pair.client.selectTitleModel({ kind: 'session' })
    const removed = await pair.client.refreshModels('pf_main')
    expect(providerOf(removed, 'pf_main').models.map((model) => model.id)).toEqual(['fast'])
    expect(removed.selectedModel).toBeNull()
    await pair.dispose()
  })

  it('stores the web search provider API key and never exposes it in snapshots', async () => {
    const pair = await createHostClient()
    await expect(pair.client.readWebSearchProvider()).resolves.toEqual(expectedWebSearchSnapshot())

    const saved = await pair.client.saveWebSearchProviderApiKey('exa', '  search-secret  ')
    expect(saved).toEqual(expectedWebSearchSnapshot(['exa']))
    await expect(pair.client.readWebSearchProvider()).resolves.toEqual(
      expectedWebSearchSnapshot(['exa']),
    )
    const snapshot = await pair.client.snapshot()
    expect(JSON.stringify(snapshot)).not.toContain('search-secret')

    const cleared = await pair.client.saveWebSearchProviderApiKey('exa', '')
    expect(cleared).toEqual(expectedWebSearchSnapshot())
    await expect(
      pair.client.saveWebSearchProviderApiKey('missing', 'secret'),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' })
    await pair.dispose()
  })

  it('selects any provider or a configured fixed provider with explicit validation', async () => {
    const pair = await createHostClient()
    const fixed = await pair.client.selectWebSearchProvider({
      kind: 'provider',
      providerId: 'exa',
    })
    expect(fixed.selection).toEqual({ kind: 'provider', providerId: 'exa' })

    const any = await pair.client.selectWebSearchProvider({ kind: 'any' })
    expect(any.selection).toEqual({ kind: 'any' })

    await expect(
      pair.client.selectWebSearchProvider({ kind: 'provider', providerId: 'deepseek' }),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' })
    await expect(
      pair.client.selectWebSearchProvider({ kind: 'provider', providerId: 'missing' }),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' })

    const saved = await pair.client.saveWebSearchProviderApiKey('deepseek', 'ds-key')
    expect(saved.providers.find((provider) => provider.id === 'deepseek')?.apiKeyConfigured).toBe(
      true,
    )
    const selected = await pair.client.selectWebSearchProvider({
      kind: 'provider',
      providerId: 'deepseek',
    })
    expect(selected.selection).toEqual({ kind: 'provider', providerId: 'deepseek' })

    await expect(pair.client.saveWebSearchProviderApiKey('deepseek', '')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    const switched = await pair.client.selectWebSearchProvider({
      kind: 'provider',
      providerId: 'exa',
    })
    expect(switched.selection).toEqual({ kind: 'provider', providerId: 'exa' })
    const cleared = await pair.client.saveWebSearchProviderApiKey('deepseek', '')
    expect(cleared.providers.find((provider) => provider.id === 'deepseek')?.apiKeyConfigured).toBe(
      false,
    )
    await pair.dispose()
  })

  it('keeps revisions monotonic across writes', async () => {
    const pair = await createHostClient({ initialSettings: providerSettingsDocument() })
    const before = await pair.client.snapshot()
    await pair.client.saveWebSearchProviderApiKey('exa', 'a')
    await pair.client.saveWebSearchProviderApiKey('exa', 'b')
    const snapshotted = await pair.client.snapshot()
    expect(snapshotted.revision).toBe(before.revision + 2)
    await pair.dispose()
  })
})
