/** 设置目标跳转测试：滚动与高亮不接管焦点，避免输入控件与移动端键盘被触发。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import SettingsItemTarget from '../impl/SettingsItemTarget.vue'
import { SETTINGS_JUMP_HIGHLIGHT_CLASS } from '../impl/settingsTargets.js'
import { useSettingsJump } from '../impl/useSettingsJump.js'
import type { NavigatorTarget } from '@vue-src/components/common/navigation/types.js'

describe('useSettingsJump', () => {
  it('scrolls and highlights the target without focusing its input control', async () => {
    const target = ref<NavigatorTarget<'main'> | null>(null)
    const wrapper = mount(
      defineComponent({
        setup() {
          useSettingsJump({ target: () => target.value })
          return () =>
            h('div', [
              h('button', { id: 'trigger' }, 'trigger'),
              h(SettingsItemTarget, { itemId: 'field' }, () => h('input', { id: 'field-input' })),
            ])
        },
      }),
      { attachTo: document.body },
    )
    const trigger = wrapper.get('#trigger').element
    if (!(trigger instanceof HTMLButtonElement)) throw new Error('Missing trigger button')
    trigger.focus()
    try {
      target.value = { page: 'main', item: 'field' }
      await nextTick()
      await nextTick()
      const item = wrapper.get('[data-settings-item="field"]').element
      expect(item.classList.contains(SETTINGS_JUMP_HIGHLIGHT_CLASS)).toBe(true)
      expect(document.activeElement).toBe(trigger)
      expect(document.activeElement?.matches('input, textarea, select')).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
