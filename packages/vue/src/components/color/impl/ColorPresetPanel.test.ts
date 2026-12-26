/** 颜色预设面板：复用标准设置行展示分组，并通过完整快照提交覆盖与重置。 */
import { COLOR_PRESET_GROUPS, COLOR_PRESET_ITEMS } from '@363045841yyt/klinechart-core'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import type { ColorPresetPanelProps } from '../types.js'
import ColorPicker from './ColorPicker.vue'
import ColorPresetPanel from './ColorPresetPanel.vue'

const wrappers: Array<VueWrapper> = []

/** 挂载颜色预设面板；设置由父组件传入，面板只通过 emit 提交变更。 */
function mountPanel(props: ColorPresetPanelProps) {
  const wrapper = mount(ColorPresetPanel, { props })
  wrappers.push(wrapper)
  return wrapper
}

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
})

describe('ColorPresetPanel', () => {
  it('按 core 分组渲染全部条目，并展示当前主题最终色值', () => {
    const wrapper = mountPanel({
      editingTheme: 'dark',
      colorPresetSettings: { preset: 'zen', dark: { volumeUp: '#222222' } },
    })

    expect(wrapper.findAll('.settings-group-title').map((node) => node.text())).toEqual(
      COLOR_PRESET_GROUPS.map((group) => group.label),
    )
    expect(wrapper.findAll('.settings-item .form-label').map((node) => node.text())).toEqual(
      COLOR_PRESET_ITEMS.map((item) => item.label),
    )
    expect(wrapper.findAll('.settings-item')).toHaveLength(COLOR_PRESET_ITEMS.length)
    expect(wrapper.text()).toContain('#222222')
  })

  it('编辑单个颜色时提交完整设置快照', () => {
    const wrapper = mountPanel({
      editingTheme: 'dark',
      colorPresetSettings: {
        preset: 'zen',
        light: { background: '#111111' },
        dark: { volumeUp: '#222222' },
      },
    })

    wrapper.findAllComponents(ColorPicker)[0]!.vm.$emit('update:modelValue', '#abcdef')
    expect(wrapper.emitted('update:colorPresetSettings')).toEqual([
      [
        {
          preset: 'zen',
          light: { background: '#111111' },
          dark: { volumeUp: '#222222', background: '#abcdef' },
        },
      ],
    ])
  })

  it('expose 重置当前主题，保留另一主题和预设', () => {
    const wrapper = mountPanel({
      editingTheme: 'dark',
      colorPresetSettings: {
        preset: 'zen',
        light: { background: '#111111' },
        dark: { volumeUp: '#222222' },
      },
    })

    wrapper.vm.resetCurrentThemeColors()
    expect(wrapper.emitted('update:colorPresetSettings')).toEqual([
      [{ preset: 'zen', light: { background: '#111111' } }],
    ])
  })
})
