/** 轴快捷按钮的可见性只跟随指针悬停与键盘焦点，鼠标点击留下的焦点不常驻展开。 */
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import PaneAxisSettings from './PaneAxisSettings.vue'

/** 挂载单条轴入口；控制器为 null 时菜单只渲染禁用项。 */
function mountSettings(hovered: boolean, bandKind: 'pane' | 'corner' = 'pane') {
  return mount(PaneAxisSettings, {
    props: { controller: null, axisId: 'axis:main:price', hovered, bandKind },
  })
}

/**
 * 派发容器内的焦点事件。
 *
 * @param root 组件根元素
 * @param type focusin 或 focusout
 * @param focusVisible 目标元素是否按键盘焦点判定
 * @param relatedTarget 焦点移向的元素
 */
async function dispatchFocus(
  root: Element,
  type: 'focusin' | 'focusout',
  focusVisible: boolean,
  relatedTarget: EventTarget | null = null,
): Promise<void> {
  const matches = vi
    .spyOn(Element.prototype, 'matches')
    .mockImplementation((selector: string) => selector === ':focus-visible' && focusVisible)
  try {
    root.dispatchEvent(new FocusEvent(type, { bubbles: true, relatedTarget }))
    await nextTick()
  } finally {
    matches.mockRestore()
  }
}

it.each([
  { label: '指针悬停时展开', hovered: true, focused: false, expected: true },
  { label: '指针离开且只有鼠标焦点时收起', hovered: false, focused: false, expected: false },
  { label: '键盘焦点允许展开', hovered: false, focused: true, expected: true },
])('$label', async ({ hovered, focused, expected }) => {
  const wrapper = mountSettings(hovered)
  try {
    if (!hovered) await dispatchFocus(wrapper.element, 'focusin', focused)
    expect(wrapper.classes('is-hovered')).toBe(hovered)
    expect(wrapper.classes('is-keyboard-focused')).toBe(focused)
    expect(wrapper.classes('is-hovered') || wrapper.classes('is-keyboard-focused')).toBe(expected)
  } finally {
    wrapper.unmount()
  }
})

it('焦点移出容器后收起，移向内部按钮时保持展开', async () => {
  const wrapper = mountSettings(false)
  try {
    await dispatchFocus(wrapper.element, 'focusin', true)
    const button = wrapper.get('button').element
    await dispatchFocus(wrapper.element, 'focusout', true, button)
    expect(wrapper.classes('is-keyboard-focused')).toBe(true)

    await dispatchFocus(wrapper.element, 'focusout', true, document.body)
    expect(wrapper.classes('is-keyboard-focused')).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

it('marks corner band entries so the button fills the time-axis cell height', () => {
  const corner = mountSettings(false, 'corner')
  const pane = mountSettings(false, 'pane')
  try {
    expect(corner.classes('is-corner')).toBe(true)
    expect(pane.classes('is-corner')).toBe(false)
  } finally {
    corner.unmount()
    pane.unmount()
  }
})
