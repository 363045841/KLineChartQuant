// Agent 时间线空态测试：验证四条快捷指令按钮完整渲染并在点击时透出对应提问文案。
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { getAgentCopy } from '../../agent-copy/index.js'
import AgentTimelineEmptyState from '../AgentTimelineEmptyState.vue'

describe('AgentTimelineEmptyState', () => {
  it('按当前语言顺序渲染四条快捷指令并在点击时触发 prompt 事件', async () => {
    const copy = getAgentCopy('zh-CN')
    const wrapper = mount(AgentTimelineEmptyState, {
      props: { locale: 'zh-CN' },
    })

    expect(wrapper.find('h2').text()).toBe(copy.emptyTitle)
    const buttons = wrapper.findAll('.empty-state__prompts button')
    expect(buttons).toHaveLength(4)
    expect(buttons.map((btn) => btn.text())).toEqual([
      copy.promptTrend,
      copy.promptRsi,
      copy.promptEma,
      copy.promptBond,
    ])

    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('prompt')).toEqual([[copy.promptRsi]])
    wrapper.unmount()
  })
})
