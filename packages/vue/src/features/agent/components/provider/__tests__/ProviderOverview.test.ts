// 提供商概览测试：活跃卡片网格与底部停用列表分层展示，停用项可直接启用。
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { ProviderView } from '../../../agent-contracts.js'
import ProviderOverview from '../ProviderOverview.vue'

/** 构造最小 Provider 视图。 */
function provider(id: string, name: string, disabled: boolean): ProviderView {
  return {
    id,
    name,
    connection: { baseUrl: 'https://a.test/v1', headers: {}, protocol: 'openai-completions' },
    connectionRevision: 1,
    credentialPresent: true,
    disabled,
    models: [
      {
        id: 'fast',
        name: 'Fast',
        maxOutputTokens: 1_000,
        reasoningEfforts: [],
      },
    ],
    disabledModelIds: [],
  }
}

describe('ProviderOverview', () => {
  it('keeps active providers in the grid and renders disabled providers in a separate list', async () => {
    const wrapper = mount(ProviderOverview, {
      props: {
        providerBusy: false,
        providers: [provider('pf_main', 'Main', false)],
        disabledProviders: [provider('pf_old', 'Old', true)],
        error: null,
        search: '',
        locale: 'en',
      },
    })
    expect(wrapper.text()).toContain('Main')
    expect(wrapper.text()).toContain('Disabled providers')
    expect(wrapper.text()).toContain('Old')
    expect(wrapper.find('.settings-group .base-chip').text()).toContain('1')
    expect(wrapper.find('.settings-group .settings-list__details').exists()).toBe(true)
    const enable = wrapper.findAll('button').find((button) => button.text() === 'Enable')
    expect(enable).toBeDefined()
    expect(enable?.classes()).toContain('base-chip-button')
    await enable?.trigger('click')
    expect(wrapper.emitted('enable')).toEqual([['pf_old']])
  })
})
