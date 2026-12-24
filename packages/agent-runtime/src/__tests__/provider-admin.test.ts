// Provider 管理 API：文档迁移、快照投影、全局模型选择、目录读取与错误语义。
import { describe, expect, it, vi } from 'vitest'
import type { ProviderConnectionDraftInput, ProviderSnapshot } from '../contracts/provider.js'
import {
  createEmptyAgentSettingsDocument,
  parseAgentSettingsDocument,
  projectProviderSettings,
} from '../host/impl/agent-settings.js'
import { createHostClient, providerSettingsDocument } from '../testing/host-client.js'

const baseUrl = 'https://provider.example.test/v1'
const connection: ProviderConnectionDraftInput = {
  baseUrl,
  headers: {},
  protocol: 'openai-completions',
}

/** 固定 id 的迁移函数，便于断言生成的提供商标识。 */
function fixedId(): string {
  return 'pf_generated'
}

/** 读取快照中的提供商，缺失时直接失败。 */
function providerOf(snapshot: ProviderSnapshot, providerId: string) {
  const provider = snapshot.providers.find((entry) => entry.id === providerId)
  if (!provider) throw new Error('missing provider')
  return provider
}

/** 构造只响应 `/models` 的 Provider fetch。 */
function catalogFetch(models: Array<{ id: string; name: string }>) {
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
  it('starts empty at the current version', () => {
    expect(parseAgentSettingsDocument(createEmptyAgentSettingsDocument())).toEqual({
      version: 6,
      revision: 0,
      providers: [],
      disabledTools: [],
      webSearchProviders: [],
    })
  })

  it('rejects unsupported versions and malformed entries', () => {
    expect(() => parseAgentSettingsDocument({ version: 9 })).toThrowError(
      expect.objectContaining({ code: 'INVALID_PAYLOAD' }),
    )
    expect(() =>
      parseAgentSettingsDocument({
        version: 6,
        revision: 0,
        providers: [{ id: 'pf', name: '', apiKey: 'k', connectionRevision: 0, enabledModels: [] }],
        disabledTools: [],
        webSearchProviders: [],
      }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_PAYLOAD' }))
  })

  it('migrates version 2 into providers and a global selected model', () => {
    const parsed = parseAgentSettingsDocument(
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
      fixedId,
    )

    expect(parsed.version).toBe(6)
    expect(parsed.providers[0]).toMatchObject({
      id: 'pf_generated',
      name: 'main',
      enabledModels: [{ id: 'fast', name: 'Fast', maxOutputTokens: 8_192 }],
    })
    expect(parsed.selectedModel).toEqual({
      providerId: 'pf_generated',
      modelId: 'fast',
      reasoningEffort: 'low',
    })
    expect(parsed.disabledTools).toEqual(['web_search'])
    expect(projectProviderSettings(parsed)).toMatchObject({
      baseUrl,
      modelId: 'fast',
      modelName: 'Fast',
      reasoningEffort: 'low',
    })
  })

  it.each([
    [4, 'exaApiKey'],
    [5, 'webSearchApiKey'],
  ] as const)(
    'migrates version %i single-provider key into the provider list',
    (version, field) => {
      const parsed = parseAgentSettingsDocument(
        {
          version,
          revision: 3,
          providers: [],
          disabledTools: [],
          [field]: 'legacy-search-key',
        },
        fixedId,
      )
      expect(parsed.version).toBe(6)
      expect(parsed.webSearchProviders).toEqual([{ id: 'exa', apiKey: 'legacy-search-key' }])
      expect(parsed).not.toHaveProperty(field)
    },
  )

  it('migrates version 3 profiles without keeping an active provider concept', () => {
    const parsed = parseAgentSettingsDocument(
      {
        version: 3,
        revision: 2,
        profiles: [
          {
            id: 'pf_one',
            name: 'One',
            apiKey: 'k',
            active: true,
            connectionRevision: 1,
            connection: { baseUrl, headers: {}, protocol: 'openai-responses' },
            models: [{ id: 'fast', name: 'Fast', maxOutputTokens: 8_192, reasoningEfforts: [] }],
            selectedModelId: 'fast',
          },
          {
            id: 'pf_two',
            name: 'Two',
            apiKey: 'k2',
            active: false,
            connectionRevision: 1,
            models: [],
          },
        ],
        disabledTools: [],
      },
      fixedId,
    )
    expect(parsed.providers.map((provider) => provider.id)).toEqual(['pf_one', 'pf_two'])
    expect(parsed.selectedModel).toEqual({ providerId: 'pf_one', modelId: 'fast' })
  })

  it('drops a stale v3 selection during migration instead of keeping invalid state', () => {
    const parsed = parseAgentSettingsDocument(
      {
        version: 3,
        revision: 1,
        profiles: [
          {
            id: 'pf',
            name: 'main',
            apiKey: 'k',
            active: true,
            connectionRevision: 1,
            models: [],
            selectedModelId: 'gone',
          },
        ],
        disabledTools: [],
      },
      fixedId,
    )
    expect(parsed.selectedModel).toBeUndefined()
    expect(projectProviderSettings(parsed)).toBeUndefined()
  })
})

describe('ProviderAdmin commands', () => {
  it('creates providers without an active concept and bumps revision once', async () => {
    const pair = await createHostClient()
    const empty = await pair.client.snapshot()
    expect(empty).toMatchObject({ revision: 0, providers: [], selectedModel: null })

    const created = await pair.client.createProvider('Main', connection)
    expect(created.revision).toBe(1)
    expect(created.providers).toEqual([
      expect.objectContaining({
        name: 'Main',
        connection,
        credentialPresent: false,
        enabledModels: [],
      }),
    ])
    await expect(pair.client.createProvider('Main', connection)).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    await pair.dispose()
  })

  it('saves provider name and connection together', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    const before = providerOf(await pair.client.snapshot(), 'pf_main')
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
    expect(savedProvider.enabledModels.map((model) => model.id)).toEqual(['fast'])

    const renamedOnly = await pair.client.saveConnection({
      providerId: 'pf_main',
      name: 'Renamed again',
      baseUrl: 'https://other.example.test/v1',
      headers: {},
      protocol: 'openai-completions',
    })
    const renamedProvider = providerOf(renamedOnly, 'pf_main')
    expect(renamedProvider.name).toBe('Renamed again')
    expect(renamedProvider.connectionRevision).toBe(savedProvider.connectionRevision)
    await pair.dispose()
  })

  it('adds, selects and removes global pool models with explicit errors', async () => {
    const pair = await createHostClient()
    await pair.client.createProvider('Main', connection)
    const providerId = (await pair.client.snapshot()).providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    await expect(pair.client.selectModel(providerId, 'fast')).rejects.toMatchObject({
      code: 'PROVIDER_MODEL_NOT_FOUND',
    })

    await pair.client.addModel(providerId, {
      id: 'fast',
      name: 'Fast',
      maxOutputTokens: 8_192,
      reasoningEfforts: ['low', 'none'],
      defaultReasoningEffort: 'low',
    })
    const selected = await pair.client.selectModel(providerId, 'fast')
    expect(selected.selectedModel).toEqual({
      providerId,
      modelId: 'fast',
      reasoningEffort: 'low',
    })

    await expect(pair.client.setReasoningEffort('high')).rejects.toMatchObject({
      code: 'INVALID_PAYLOAD',
    })
    const effort = await pair.client.setReasoningEffort('none')
    expect(effort.selectedModel?.reasoningEffort).toBe('none')

    const removed = await pair.client.removeModel(providerId, 'fast')
    expect(providerOf(removed, providerId).enabledModels).toEqual([])
    expect(removed.selectedModel).toBeNull()
    await pair.dispose()
  })

  it('deleting a provider clears its selected model and keeps other providers', async () => {
    const pair = await createHostClient()
    await pair.client.createProvider('First', connection)
    await pair.client.createProvider('Second', connection)
    const before = await pair.client.snapshot()
    const first = before.providers[0]
    if (!first) throw new Error('missing provider')
    await pair.client.addModel(first.id, {
      id: 'fast',
      name: 'Fast',
      maxOutputTokens: 8_192,
      reasoningEfforts: [],
    })
    await pair.client.selectModel(first.id, 'fast')
    const deleted = await pair.client.deleteProvider(first.id)
    expect(deleted.providers).toHaveLength(1)
    expect(deleted.providers[0].name).toBe('Second')
    expect(deleted.selectedModel).toBeNull()
    await pair.dispose()
  })

  it('reads the catalog on every call instead of caching it', async () => {
    const fetch = catalogFetch([{ id: 'fast', name: 'Fast' }])
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch,
    })

    const first = await pair.client.refreshCatalog('pf_main')
    const second = await pair.client.refreshCatalog('pf_main')
    expect(first.providerId).toBe('pf_main')
    expect(first.availableModels.map((model) => model.id)).toEqual(['fast'])
    expect(second.availableModels.map((model) => model.id)).toEqual(['fast'])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(first.connectionRevision).toBe(1)
    await pair.dispose()
  })

  it('stores the web search provider API key and never exposes it in snapshots', async () => {
    const pair = await createHostClient()
    const saved = await pair.client.saveWebSearchProviderApiKey('exa', '  search-secret  ')
    expect(saved.providers).toEqual([
      {
        id: 'exa',
        name: 'EXA',
        apiKeyUrl: 'https://dashboard.exa.ai/api-keys',
        apiKeyConfigured: true,
      },
    ])
    await expect(pair.client.readWebSearchProvider()).resolves.toEqual({
      providers: [
        {
          id: 'exa',
          name: 'EXA',
          apiKeyUrl: 'https://dashboard.exa.ai/api-keys',
          apiKeyConfigured: true,
        },
      ],
    })
    const snapshot = await pair.client.snapshot()
    expect(JSON.stringify(snapshot)).not.toContain('search-secret')

    const cleared = await pair.client.saveWebSearchProviderApiKey('exa', '')
    expect(cleared.providers).toEqual([
      {
        id: 'exa',
        name: 'EXA',
        apiKeyUrl: 'https://dashboard.exa.ai/api-keys',
        apiKeyConfigured: false,
      },
    ])
    await expect(
      pair.client.saveWebSearchProviderApiKey('missing', 'secret'),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED' })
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
