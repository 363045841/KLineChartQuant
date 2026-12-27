/** 原生滚动条自动隐藏测试：滚动期间标记容器，停止后延迟移除。 */

import { afterEach, expect, it, vi } from 'vitest'
import { installScrollbarAutoHide, SCROLLBAR_HIDE_DELAY_MS } from '../scrollbarAutoHide.js'

afterEach(() => {
  vi.useRealTimers()
})

it('marks the scrolled element active and clears it after the hide delay', () => {
  vi.useFakeTimers()
  installScrollbarAutoHide()
  const scroller = document.createElement('div')
  document.body.append(scroller)
  try {
    scroller.dispatchEvent(new Event('scroll'))
    expect(scroller.classList.contains('klc-scrollbar-active')).toBe(true)
    vi.advanceTimersByTime(SCROLLBAR_HIDE_DELAY_MS - 1)
    expect(scroller.classList.contains('klc-scrollbar-active')).toBe(true)
    vi.advanceTimersByTime(1)
    expect(scroller.classList.contains('klc-scrollbar-active')).toBe(false)
  } finally {
    scroller.remove()
  }
})
