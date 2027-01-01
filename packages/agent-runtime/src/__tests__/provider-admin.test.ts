// 设置文档解析、Provider 模型同步、停用/选择派生与网络搜索设置的宿主 API 契约。
import { describe, expect, it, vi } from 'vitest'
import {
  type ProviderConnectionDraftInput,
  type ProviderSnapshot,
  resolveModelInputModalities,
  resolveModelPreference,
} from '../contracts/provider.js'
import type { WebSearchProviderSnapshot, WebSearchSelection } from '../contracts/web-search.js'
import {
  createEmptyAgentSettingsDocument,
  parseAgentSettingsDocument,
  projectProviderRuntimeSettings,
} from '../host/impl/agent-settings.js'
import { WEB_SEARCH_PROVIDERS } from '../search/web-search-providers.js'
import { createHostClient, providerSettingsDocument } from '../testing/host-client.js'

const baseUrl = 'https://provider.example.test/v1'
const connection: ProviderConnectionDraftInput = {
  baseUrl,
  headers: {},
  protocol: 'openai-completions',
}

/** 远端目录里的模型条目形状，允许携带思考强度与输入模态声明。 */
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

/** 读取快照中指定模型的输入模态投影。 */
function modelOf(snapshot: ProviderSnapshot, providerId: string, modelId: string) {
  const model = providerOf(snapshot, providerId).models.find((entry) => entry.id === modelId)
  if (!model) throw new Error(`missing model ${modelId}`)
  return model
}

describe('Agent settings document', () => {
  it('starts empty at the current version with preference-based selections', () => {
    expect(parseAgentSettingsDocument(createEmptyAgentSettingsDocument())).toEqual({
      version: 11,
      revision: 0,
      providers: [],
      titleModelPreference: { kind: 'session' },
      disabledTools: [],
      webSearchSelection: { kind: 'any' },
      webSearchProviders: [],
    })
  })

  it('round-trips a complete current-version document without validating preference availability', () => {
    const document = {
      version: 11,
      revision: 3,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 2,
          disabled: false,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              defaultReasoningEffort: 'low',
              catalogInputModalities: ['text', 'image'],
            },
            {
              id: 'slow',
              name: 'Slow',
              maxOutputTokens: 8_192,
              reasoningEfforts: [],
              inputModalityOverride: ['text'],
            },
          ],
          disabledModelIds: ['slow', 'missing-from-catalog'],
        },
      ],
      modelPreference: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModelPreference: { kind: 'fixed', providerId: 'pf_main', modelId: 'fast' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'deepseek' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    }
    expect(parseAgentSettingsDocument(document)).toEqual(document)
  })

  it.each([
    { name: 'v7', version: 7 },
    { name: 'v8', version: 8 },
    { name: 'v9', version: 9 },
    { name: 'v10', version: 10 },
  ])('migrates a $name document to v11 preferences and additive provider flags', ({ version }) => {
    const legacyModel =
      version === 10
        ? {
            id: 'fast',
            name: 'Fast',
            maxOutputTokens: 8_192,
            reasoningEfforts: ['low'],
            inputModalities: ['text', 'image'],
          }
        : {
            id: 'fast',
            name: 'Fast',
            maxOutputTokens: 8_192,
            reasoningEfforts: ['low'],
          }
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
            ? { enabledModels: [legacyModel] }
            : { models: [legacyModel], disabledModelIds: [] }),
        },
      ],
      selectedModel: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      ...(version >= 9 ? { titleModel: { kind: 'session' } } : {}),
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    })
    expect(migrated).toEqual({
      version: 11,
      revision: 5,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 3,
          disabled: false,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              ...(version === 10
                ? { inputModalityOverride: ['text', 'image'] }
                : {}),
            },
          ],
          disabledModelIds: [],
        },
      ],
      modelPreference: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModelPreference: { kind: 'session' },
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
      version: 11,
      revision: 4,
      providers: [
        {
          id: 'pf_main',
          name: 'Main',
          apiKey: 'secret',
          connectionRevision: 3,
          disabled: false,
          connection: { baseUrl, headers: { 'X-Test': '1' }, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
            },
          ],
          disabledModelIds: [],
        },
        {
          id: 'pf_backup',
          name: 'Backup',
          apiKey: 'backup-secret',
          connectionRevision: 1,
          disabled: false,
          models: [],
          disabledModelIds: [],
        },
      ],
      modelPreference: { providerId: 'pf_main', modelId: 'fast', reasoningEffort: 'low' },
      titleModelPreference: { kind: 'session' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [{ id: 'exa', apiKey: 'search-key' }],
    })
  })

  it('treats a v3 selection missing from the pool as unavailable through derivation', () => {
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
    expect(migrated.modelPreference).toBeUndefined()
    expect(projectProviderRuntimeSettings(migrated)).toBeUndefined()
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
      version: 11,
      revision: 1,
      providers: [
        {
          id: 'pf_generated',
          name: 'main',
          apiKey: 'sk-1',
          connectionRevision: 1,
          disabled: false,
          connection: { baseUrl, headers: {}, protocol: 'openai-responses' },
          models: [
            {
              id: 'fast',
              name: 'Fast',
              maxOutputTokens: 8_192,
              reasoningEfforts: ['low'],
              contextWindow: 32_768,
            },
          ],
          disabledModelIds: [],
        },
      ],
      modelPreference: { providerId: 'pf_generated', modelId: 'fast', reasoningEffort: 'low' },
      titleModelPreference: { kind: 'session' },
      disabledTools: ['web_search'],
      webSearchSelection: { kind: 'provider', providerId: 'exa' },
      webSearchProviders: [],
    })
  })

  const baseDocument = {
    version: 11,
    revision: 0,
    providers: [],
    titleModelPreference: { kind: 'session' },
    disabledTools: [],
    webSearchSelection: { kind: 'any' },
    webSearchProviders: [],
  }
  const minimalProvider = {
    id: 'pf',
    name: 'Main',
    apiKey: 'k',
    connectionRevision: 1,
    disabled: false,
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
      name: 'Provider 缺少 disabled 布尔值',
      document: {
        ...baseDocument,
        providers: [{ ...minimalProvider, disabled: undefined }],
      },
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
      name: '停用模型偏好存在重复 id',
      document: {
        ...baseDocument,
        providers: [{ ...minimalProvider, disabledModelIds: ['fast', 'fast'] }],
      },
    },
    {
      name: '模型选择偏好不是对象',
      document: { ...baseDocument, modelPreference: 'fast' },
    },
    {
      name: '模型选择偏好思考强度非法',
      document: {
        ...baseDocument,
        modelPreference: { providerId: 'pf', modelId: 'fast', reasoningEffort: 'extreme' },
      },
    },
    {
      name: '标题总结模型偏好 kind 非法',
      document: { ...baseDocument, titleModelPreference: { kind: 'other' } },
    },
    {
      name: '未知网络搜索提供商凭据',
      document: {
        ...baseDocument,
        webSearchProviders: [{ id: 'missing', apiKey: 'k' }],
      },
    },
    {
      name: '偏好的网络搜索提供商不存在',
      document: {
        ...baseDocument,
        webSearchSelection: { kind: 'provider', providerId: 'missing' },
      },
    },
  ])('rejects invalid settings document: $name', ({ document }) => {
    expect(() => parseAgentSettingsDocument(document)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PAYLOAD' }),
    )
  })

  it('accepts stale selection preferences and resolves availability through shared selectors', () => {
    const parsed = parseAgentSettingsDocument({
      ...baseDocument,
      providers: [{ ...minimalProvider, disabled: true }],
      modelPreference: { providerId: 'pf', modelId: 'missing' },
      titleModelPreference: { kind: 'fixed', providerId: 'missing', modelId: 'fast' },
      webSearchSelection: { kind: 'provider', providerId: 'deepseek' },
    })
    expect(resolveModelPreference(parsed.providers, parsed.modelPreference)).toBeNull()
    expect(projectProviderRuntimeSettings(parsed)).toBeUndefined()
  })

  it('projects runtime settings from the effective selection and connection', () => {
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
              defaultReasoningEffort: 'low',
              inputModalityOverride: ['text', 'image'],
            },
          ],
        },
      ],
      modelPreference: { providerId: 'pf', modelId: 'fast' },
    })
    expect(projectProviderRuntimeSettings(parsed)?.settings).toMatchObject({
      baseUrl,
      modelId: 'fast',
      modelName: 'Fast',
      reasoningEffort: 'low',
      inputModalities: ['text', 'image'],
    })
    const disabled = parseAgentSettingsDocument({
      ...parsed,
      version: 11,
      providers: parsed.providers.map((provider) => ({ ...provider, disabled: true })),
    })
    expect(projectProviderRuntimeSettings(disabled)).toBeUndefined()
  })
})

describe('ProviderAdmin commands', () => {
  it('creates providers enabled by default and bumps revision once', async () => {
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
        disabled: false,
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

  it('derives effective model selection, reasoning effort and model availability from preferences', async () => {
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
    expect(modelOf(first, 'pf_main', 'fast')).toMatchObject({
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

    // 停用只改变可用性；重新启用后原模型选择与思考强度偏好自动恢复。
    const enabled = await pair.client.setModelEnabled('pf_main', 'fast', true)
    expect(providerOf(enabled, 'pf_main').disabledModelIds).toEqual([])
    expect(enabled.selectedModel).toEqual({
      providerId: 'pf_main',
      modelId: 'fast',
      reasoningEffort: 'none',
    })
    await pair.dispose()
  })

  it('sets model input modality overrides only when the catalog has not declared them', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    const declared = await pair.client.setModelInputModalities('pf_main', 'fast', ['text', 'image'])
    const model = modelOf(declared, 'pf_main', 'fast')
    expect(model.inputModalityOverride).toEqual(['text', 'image'])
    expect(resolveModelInputModalities(model)).toEqual(['text', 'image'])

    await expect(
      pair.client.setModelInputModalities('pf_main', 'missing', ['text', 'image']),
    ).rejects.toMatchObject({ code: 'PROVIDER_MODEL_NOT_FOUND' })
    for (const invalid of [[], ['image'], ['text', 'text']] as const) {
      await expect(
        pair.client.setModelInputModalities('pf_main', 'fast', [...invalid]),
      ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })
    }
    await pair.dispose()
  })

  it('keeps catalog declarations separate from manual overrides across refreshes', async () => {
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
    expect(modelOf(refreshed, 'pf_main', 'fast').catalogInputModalities).toEqual(['text', 'image'])
    expect(modelOf(refreshed, 'pf_main', 'slow').inputModalityOverride).toEqual(['text', 'image'])
    expect(resolveModelInputModalities(modelOf(refreshed, 'pf_main', 'slow'))).toEqual([
      'text',
      'image',
    ])
    await expect(
      pair.client.setModelInputModalities('pf_main', 'fast', ['text']),
    ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })

    catalogModels.splice(
      0,
      catalogModels.length,
      { id: 'fast', name: 'Fast', input_modalities: ['text'] },
      { id: 'slow', name: 'Slow' },
    )
    const second = await pair.client.refreshModels('pf_main')
    expect(resolveModelInputModalities(modelOf(second, 'pf_main', 'fast'))).toEqual(['text'])
    // 目录撤销声明后，手动声明仍然生效；目录声明本身不残留。
    expect(modelOf(second, 'pf_main', 'fast').catalogInputModalities).toEqual(['text'])
    expect(resolveModelInputModalities(modelOf(second, 'pf_main', 'slow'))).toEqual([
      'text',
      'image',
    ])

    catalogModels.splice(0, catalogModels.length, { id: 'fast', name: 'Fast' })
    const third = await pair.client.refreshModels('pf_main')
    expect(modelOf(third, 'pf_main', 'fast').catalogInputModalities).toBeUndefined()
    expect(resolveModelInputModalities(modelOf(third, 'pf_main', 'fast'))).toEqual(['text'])
    await pair.dispose()
  })

  it('lets provider disable and title/model changes keep preferences effective through derivation', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [
          { id: 'fast', name: 'Fast' },
          { id: 'slow', name: 'Slow' },
        ],
        selectedModel: { providerId: 'pf_main', modelId: 'fast' },
      }),
    })
    await pair.client.selectTitleModel({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })

    const disabled = await pair.client.setProviderEnabled('pf_main', false)
    expect(providerOf(disabled, 'pf_main').disabled).toBe(true)
    expect(providerOf(disabled, 'pf_main').models.map((model) => model.id)).toEqual([
      'fast',
      'slow',
    ])
    expect(disabled.selectedModel).toBeNull()
    expect(disabled.titleModel).toEqual({ kind: 'session' })
    await expect(pair.client.selectModel('pf_main', 'slow')).rejects.toMatchObject({
      code: 'PROVIDER_MODEL_NOT_FOUND',
    })
    await expect(
      pair.client.selectTitleModel({ kind: 'fixed', providerId: 'pf_main', modelId: 'slow' }),
    ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })

    const enabled = await pair.client.setProviderEnabled('pf_main', true)
    expect(providerOf(enabled, 'pf_main').disabled).toBe(false)
    expect(enabled.selectedModel).toEqual({ providerId: 'pf_main', modelId: 'fast' })
    expect(enabled.titleModel).toEqual({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })
    await pair.dispose()
  })

  it('deletes a provider without rewriting or rejecting stored selection preferences', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [{ id: 'fast', name: 'Fast' }],
        selectedModel: { providerId: 'pf_main', modelId: 'fast' },
      }),
    })
    await pair.client.selectTitleModel({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })
    await pair.client.createProvider('Second', connection)
    const deleted = await pair.client.deleteProvider('pf_main')
    expect(deleted.providers).toHaveLength(1)
    expect(deleted.providers[0]?.name).toBe('Second')
    expect(deleted.selectedModel).toBeNull()
    expect(deleted.titleModel).toEqual({ kind: 'session' })
    await pair.dispose()
  })

  it('refreshes models every call while retaining user preferences and model overrides', async () => {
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
        selectedModel: { providerId: 'pf_main', modelId: 'stale' },
      }),
      fetch,
    })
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
    // 停用偏好不要求模型当前存在；目录移出后仍保留，模型回来时自动恢复停用。
    expect(providerOf(second, 'pf_main').disabledModelIds).toEqual(['fast', 'slow'])
    expect(fetch).toHaveBeenCalledTimes(2)
    await pair.dispose()
  })

  it('refreshes a catalog that removes a fixed title model without rejecting or rewriting preference', async () => {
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
    await pair.client.selectTitleModel({
      kind: 'fixed',
      providerId: 'pf_main',
      modelId: 'fast',
    })
    catalogModels.splice(0, catalogModels.length, { id: 'slow', name: 'Slow' })
    const refreshed = await pair.client.refreshModels('pf_main')
    expect(providerOf(refreshed, 'pf_main').models.map((model) => model.id)).toEqual(['slow'])
    expect(refreshed.selectedModel).toBeNull()
    expect(refreshed.titleModel).toEqual({ kind: 'session' })
    await pair.dispose()
  })

  it('stores web search credentials without exposing them and allows clearing a selected provider key', async () => {
    const pair = await createHostClient()
    await expect(pair.client.readWebSearchProvider()).resolves.toEqual(expectedWebSearchSnapshot())

    const saved = await pair.client.saveWebSearchProviderApiKey('exa', '  search-secret  ')
    expect(saved).toEqual(expectedWebSearchSnapshot(['exa']))
    const snapshot = await pair.client.snapshot()
    expect(JSON.stringify(snapshot)).not.toContain('search-secret')

    const fixed = await pair.client.selectWebSearchProvider({
      kind: 'provider',
      providerId: 'exa',
    })
    expect(fixed.selection).toEqual({ kind: 'provider', providerId: 'exa' })
    const cleared = await pair.client.saveWebSearchProviderApiKey('exa', '')
    expect(cleared).toEqual(expectedWebSearchSnapshot([], { kind: 'provider', providerId: 'exa' }))
    await expect(
      pair.client.saveWebSearchProviderApiKey('missing', 'secret'),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' })
    await pair.dispose()
  })

  it('selects any provider or a configured fixed provider while validating new choices', async () => {
    const pair = await createHostClient()
    const saved = await pair.client.saveWebSearchProviderApiKey('exa', 'exa-key')
    expect(saved.providers.find((provider) => provider.id === 'exa')?.apiKeyConfigured).toBe(true)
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

    await pair.client.saveWebSearchProviderApiKey('deepseek', 'ds-key')
    const selected = await pair.client.selectWebSearchProvider({
      kind: 'provider',
      providerId: 'deepseek',
    })
    expect(selected.selection).toEqual({ kind: 'provider', providerId: 'deepseek' })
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
