// 跨 Provider 模型池投影测试：停用过滤、分组与选中态只来自同一份快照。
import { describe, expect, it } from 'vitest'
import type { ProviderSnapshot } from '../../../agent-contracts.js'
import { providerModelName, providerModelPoolGroups } from '../impl/providerModelPool.js'

const snapshot: ProviderSnapshot = {
  revision: 1,
  selectedModel: null,
  titleModel: { kind: 'session' },
  providers: [
    {
      id: 'pf_main',
      name: 'Main',
      connection: { baseUrl: 'https://a.test/v1', headers: {}, protocol: 'openai-completions' },
      connectionRevision: 1,
      credentialPresent: true,
      disabled: false,
      models: [
        {
          id: 'fast',
          name: 'Fast',
          maxOutputTokens: 1_000,
          reasoningEfforts: [],
        },
        {
          id: 'slow',
          name: 'Slow',
          maxOutputTokens: 1_000,
          reasoningEfforts: [],
        },
      ],
      disabledModelIds: ['slow'],
    },
    {
      id: 'pf_disabled',
      name: 'Disabled',
      connection: { baseUrl: 'https://b.test/v1', headers: {}, protocol: 'openai-completions' },
      connectionRevision: 1,
      credentialPresent: true,
      disabled: true,
      models: [
        {
          id: 'vision',
          name: 'Vision',
          maxOutputTokens: 1_000,
          reasoningEfforts: [],
        },
      ],
      disabledModelIds: [],
    },
    {
      id: 'pf_empty',
      name: 'Empty',
      connection: null,
      connectionRevision: 0,
      credentialPresent: false,
      disabled: false,
      models: [],
      disabledModelIds: [],
    },
  ],
}

describe('providerModelPoolGroups', () => {
  it('groups enabled models by enabled provider and omits empty or disabled providers', () => {
    expect(providerModelPoolGroups(snapshot, { providerId: 'pf_main', modelId: 'fast' })).toEqual([
      {
        id: 'pf_main',
        label: 'Main',
        items: [{ id: 'fast', label: 'Fast', checked: true, selection: 'radio' }],
      },
    ])
    expect(() =>
      providerModelName(snapshot, { providerId: 'pf_disabled', modelId: 'vision' }),
    ).toThrow('The selected model is not in the Provider model pool.')
  })

  it('resolves a selected model name and rejects references outside the pool', () => {
    expect(providerModelName(snapshot, { providerId: 'pf_main', modelId: 'fast' })).toBe('Fast')
    expect(() =>
      providerModelName(snapshot, { providerId: 'pf_main', modelId: 'missing' }),
    ).toThrow('The selected model is not in the Provider model pool.')
  })
})
