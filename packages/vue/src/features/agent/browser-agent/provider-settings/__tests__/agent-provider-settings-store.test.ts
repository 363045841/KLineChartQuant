// Provider 设置 store：真实宿主 + 真实页面客户端，走与浏览器一致的结构化克隆边界。

import {
  createHostClient,
  providerSettingsDocument,
} from '@363045841yyt/klinechart-agent-runtime/testing'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type ProviderConnectionDraftInput,
  resolveModelInputModalities,
} from '../../../agent-contracts.js'
import { useAgentProviderSettingsStore } from '../impl/agent-provider-settings-store.js'

const connection: ProviderConnectionDraftInput = {
  baseUrl: 'https://provider.example.test/v1',
  headers: {},
  protocol: 'openai-completions',
}

/** 只响应 `/models` 的 Provider fetch。 */
function catalogFetch() {
  return vi.fn<typeof globalThis.fetch>(async (input) => {
    if (String(input).endsWith('/models')) {
      return new Response(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'fast', name: 'Fast' },
            { id: 'slow', name: 'Slow' },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    return new Response('', { status: 404 })
  })
}

describe('AgentProviderSettingsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('loads a fresh catalog for each provider and enables all returned models', async () => {
    const fetch = catalogFetch()
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch,
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)

    await store.load()
    const provider = store.providers[0]
    if (!provider) throw new Error('missing provider')
    expect(provider.name).toBe('Default')
    expect(provider.connection?.baseUrl).toBe('https://provider.example.test/v1')
    expect(store.catalogStates[provider.id]).toBeUndefined()

    await store.loadModels()
    expect(store.providers[0]?.models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(store.catalogStates[provider.id]).toEqual({
      phase: 'ready',
      connectionRevision: provider.connectionRevision,
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    await pair.dispose()
  })

  it('selects from the default model set and toggles model disable preferences', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch: catalogFetch(),
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    await store.loadModels()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    expect(store.providers[0]?.models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(store.ready).toBe(false)
    await store.selectModel(providerId, 'fast')
    expect(store.selectedModel).toEqual({ providerId, modelId: 'fast' })
    expect(store.ready).toBe(true)

    await store.setModelEnabled(providerId, 'slow', false)
    expect(store.providers[0]?.disabledModelIds).toEqual(['slow'])
    await expect(store.selectModel(providerId, 'slow')).resolves.toBe(false)
    expect(store.errors.models?.code).toBe('PROVIDER_MODEL_NOT_FOUND')

    await store.setModelEnabled(providerId, 'fast', false)
    expect(store.providers[0]?.disabledModelIds).toEqual(['slow', 'fast'])
    expect(store.selectedModel).toBeNull()
    expect(store.ready).toBe(false)
    await pair.dispose()
  })

  it('updates model input modalities through the host command', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    await expect(
      store.setModelInputModalities(providerId, 'fast', ['text', 'image']),
    ).resolves.toBe(true)
    expect(store.providers[0]?.models[0]?.inputModalityOverride).toEqual(['text', 'image'])
    expect(resolveModelInputModalities(store.providers[0]?.models[0] ?? {})).toEqual([
      'text',
      'image',
    ])
    await expect(store.setModelInputModalities(providerId, 'fast', ['image'])).resolves.toBe(false)
    expect(store.errors.models?.code).toBe('INVALID_PAYLOAD')
    await pair.dispose()
  })

  it('lets disabling a referenced title model succeed through selection derivation', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({
        models: [{ id: 'fast', name: 'Fast' }],
        selectedModel: { providerId: 'pf_main', modelId: 'fast' },
      }),
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    expect(store.titleModel).toEqual({ kind: 'session' })
    await expect(
      store.selectTitleModel({ kind: 'fixed', providerId, modelId: 'fast' }),
    ).resolves.toBe(true)
    expect(store.titleModel).toEqual({ kind: 'fixed', providerId, modelId: 'fast' })

    await expect(store.setModelEnabled(providerId, 'fast', false)).resolves.toBe(true)
    expect(providerId).toBe('pf_main')
    expect(store.titleModel).toEqual({ kind: 'session' })
    expect(store.selectedModel).toBeNull()

    await expect(store.setModelEnabled(providerId, 'fast', true)).resolves.toBe(true)
    expect(store.titleModel).toEqual({ kind: 'fixed', providerId, modelId: 'fast' })
    expect(store.selectedModel).toEqual({ providerId, modelId: 'fast' })
    await pair.dispose()
  })

  it('disables and re-enables a provider without clearing selections or models', async () => {
    const fetch = catalogFetch()
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch,
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    await store.loadModels()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')
    await store.selectModel(providerId, 'fast')
    await store.selectTitleModel({ kind: 'fixed', providerId, modelId: 'fast' })

    await expect(store.setProviderEnabled(providerId, false)).resolves.toBe(true)
    expect(store.providers[0]?.disabled).toBe(true)
    expect(store.providers[0]?.models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(store.selectedModel).toBeNull()
    expect(store.titleModel).toEqual({ kind: 'session' })
    expect(store.ready).toBe(false)
    expect(store.catalogStates[providerId]).toBeUndefined()

    await store.loadModels()
    expect(fetch).toHaveBeenCalledTimes(1)

    await expect(store.setProviderEnabled(providerId, true)).resolves.toBe(true)
    expect(store.providers[0]?.disabled).toBe(false)
    expect(store.selectedModel).toEqual({ providerId, modelId: 'fast' })
    expect(store.titleModel).toEqual({ kind: 'fixed', providerId, modelId: 'fast' })
    expect(store.ready).toBe(true)
    await store.loadModels()
    expect(fetch).toHaveBeenCalledTimes(2)
    await pair.dispose()
  })

  it('keeps models when the connection changes and refreshes the catalog', async () => {
    const fetch = catalogFetch()
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument({ models: [{ id: 'fast', name: 'Fast' }] }),
      fetch,
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    await store.loadModels()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')
    const before = store.providers[0]?.connectionRevision
    expect(store.providers[0]?.models.map((model) => model.id)).toEqual(['fast', 'slow'])

    await expect(
      store.saveConnection({
        providerId,
        name: 'Renamed',
        baseUrl: 'https://other.example.test/v1',
        headers: {},
        protocol: 'openai-completions',
      }),
    ).resolves.toBe(true)
    await store.loadModels()

    const provider = store.providers[0]
    expect(provider?.name).toBe('Renamed')
    expect(provider?.connectionRevision).toBe((before ?? 0) + 1)
    expect(provider?.models.map((model) => model.id)).toEqual(['fast', 'slow'])
    expect(fetch).toHaveBeenCalledTimes(2)
    const state = store.catalogStates[providerId]
    expect(state?.phase).toBe('ready')
    if (state?.phase === 'ready') {
      expect(state.connectionRevision).toBe(provider?.connectionRevision)
    }
    await pair.dispose()
  })

  it('drops a catalog refresh that finishes after the provider is disabled', async () => {
    let releaseFetch: (() => void) | undefined
    const fetchGate = new Promise<void>((resolve) => {
      releaseFetch = resolve
    })
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      if (String(input).endsWith('/models')) {
        await fetchGate
        return new Response(
          JSON.stringify({ object: 'list', data: [{ id: 'fast', name: 'Fast' }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response('', { status: 404 })
    })
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch,
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    const refreshing = store.refreshModels(providerId)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    await expect(store.setProviderEnabled(providerId, false)).resolves.toBe(true)
    releaseFetch?.()
    await refreshing

    expect(store.catalogStates[providerId]).toBeUndefined()
    await expect(store.setProviderEnabled(providerId, true)).resolves.toBe(true)
    await store.loadModels()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(store.catalogStates[providerId]?.phase).toBe('ready')
    await pair.dispose()
  })

  it('reports duplicate provider names in the provider error slot', async () => {
    const pair = await createHostClient({ initialSettings: providerSettingsDocument() })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()

    const secondId = await store.createProvider('Second', connection)
    if (!secondId) throw new Error('missing created provider')
    await expect(
      store.saveConnection({
        providerId: secondId,
        name: 'Default',
        baseUrl: connection.baseUrl,
        headers: connection.headers,
        protocol: connection.protocol,
      }),
    ).resolves.toBe(false)
    expect(store.errors.connection?.code).toBe('INVALID_PAYLOAD')
    expect(store.errors.provider).toBeNull()
    expect(store.providers.map((provider) => provider.name)).toEqual(['Default', 'Second'])
    await pair.dispose()
  })

  it('surfaces a catalog error per provider without overwriting other domains', async () => {
    const pair = await createHostClient({
      initialSettings: providerSettingsDocument(),
      fetch: vi.fn<typeof globalThis.fetch>(async () => new Response('', { status: 401 })),
    })
    const store = useAgentProviderSettingsStore()
    store.bindAdmin(pair.client)
    await store.load()
    const providerId = store.providers[0]?.id
    if (!providerId) throw new Error('missing provider')

    await store.loadModels()

    const state = store.catalogStates[providerId]
    expect(state?.phase).toBe('error')
    if (state?.phase === 'error') {
      expect(state.error.code).toBe('PROVIDER_AUTHENTICATION')
      expect(state.error.message).not.toBe('The Provider operation failed.')
    }
    expect(store.errors.snapshot).toBeNull()
    await pair.dispose()
  })
})
