/** 参考线标签区分参数设置、拖动和停用。 */
import AlertLinesOverlay from '@vue-src/components/alert/AlertLinesOverlay.vue'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'

const line = {
  key: 'alert:upper',
  ruleId: 'alert',
  priceText: '105.00',
  condition: '进入通道',
  top: 70,
  editable: true,
  draggable: true,
}

/** 派发一个可以被图表标签捕获的主指针事件。 */
function pointer(target: HTMLElement, type: string, y: number, x = 0): void {
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, isPrimary: true, pointerId: 1, clientX: x, clientY: y,
  }))
}

it.each<{
  name: string
  move: readonly [x: number, y: number]
  up: readonly [x: number, y: number]
  edit?: boolean
  drag?: boolean
  cancel?: boolean
}>([
  { name: '轻点', move: [0, 2], up: [0, 2], edit: true },
  { name: '垂直拖动后回到原位', move: [0, -10], up: [0, 0], drag: true },
  { name: '水平滑动', move: [10, 0], up: [10, 0] },
  { name: '取消拖动', move: [0, -10], up: [0, 0], cancel: true, drag: true },
])('$name 只触发对应动作', ({ move, up, edit, drag, cancel }) => {
  const wrapper = mount(AlertLinesOverlay, { props: { lines: [line] } })
  try {
    const trigger = wrapper.get<HTMLButtonElement>('.alert-lines__trigger').element
    const overlay = wrapper.get<HTMLElement>('.alert-lines').element
    pointer(trigger, 'pointerdown', 70)
    pointer(overlay, 'pointermove', 70 + move[1], move[0])
    pointer(overlay, cancel ? 'pointercancel' : 'pointerup', 70 + up[1], up[0])
    trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))

    expect(wrapper.emitted('edit')).toEqual(edit ? [['alert']] : undefined)
    expect(wrapper.emitted('dragEnd')).toEqual(drag ? [cancel ? [] : [up[1]]] : undefined)
  } finally {
    wrapper.unmount()
  }
})

it('opens settings through button activation and keeps the close action separate', async () => {
  const wrapper = mount(AlertLinesOverlay, { props: { lines: [line] } })
  try {
    wrapper.get<HTMLButtonElement>('.alert-lines__trigger').element.click()
    await wrapper.get('.alert-lines__close').trigger('click')

    expect(wrapper.emitted('edit')).toEqual([['alert']])
    expect(wrapper.emitted('disable')).toEqual([['alert']])
    expect(wrapper.emitted('dragStart')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})
