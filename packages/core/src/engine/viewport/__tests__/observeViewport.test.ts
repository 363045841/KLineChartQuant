/** 视口观察只解析有效测量，不把原生 scroll 当成输入。 */
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { observeViewport } from '../observeViewport'

function setClientSize(element: HTMLElement, width: number, height: number): void {
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: width })
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: height })
}

describe('observeViewport', () => {
  it('reports unavailable for a zero-box container and never listens to scroll', () => {
    const container = document.createElement('div')
    setClientSize(container, 0, 0)
    const addListener = vi.spyOn(container, 'addEventListener')
    const measurements: Array<unknown> = []

    const stop = observeViewport(container, (measurement) => measurements.push(measurement))
    expect(measurements).toEqual([null])
    expect(addListener).not.toHaveBeenCalledWith('scroll', expect.any(Function), expect.anything())

    setClientSize(container, 800, 400)
    container.scrollLeft = 0
    container.dispatchEvent(new Event('scroll'))
    expect(measurements).toEqual([null])

    stop()
  })
})
