/** 设置目标跳转：登记目标节点、等待异步页面渲染、滚动聚焦并驱动目标元素自身的一次性高亮。 */
import { nextTick, onBeforeUnmount, provide, watch } from 'vue'
import type { SettingsTarget } from '../types.js'
import {
  SETTINGS_JUMP_HIGHLIGHT_CLASS,
  SETTINGS_TARGET_HOST,
  type SettingsTargetHost,
} from './settingsTargets.js'

export interface SettingsJumpOptions<Page extends string> {
  /** 当前设置目标；页面级目标不触发设置项定位。 */
  readonly target: () => SettingsTarget<Page> | null
}

const FOCUSABLE_SELECTOR = 'button, a, input, select, textarea, summary, [tabindex]'

/**
 * 监听设置目标变化，通过设置项登记表定位并播放可取消的一次性高亮。
 *
 * @param options 目标读取
 */
export function useSettingsJump<Page extends string>(options: SettingsJumpOptions<Page>): void {
  const elements = new Map<string, HTMLElement>()
  const pending = new Map<string, Set<(element: HTMLElement) => void>>()
  let pendingCancel: (() => void) | null = null
  let highlightedElement: HTMLElement | null = null
  let lastClearedHighlight: HTMLElement | null = null
  let animationHandler: ((event: AnimationEvent) => void) | null = null
  let temporaryTabindexElement: HTMLElement | null = null
  let requestId = 0

  /** 登记设置项节点，并唤醒等待该设置项出现的跳转。 */
  function register(itemId: string, element: HTMLElement): () => void {
    elements.set(itemId, element)
    const callbacks = pending.get(itemId)
    if (callbacks) {
      pending.delete(itemId)
      for (const callback of callbacks) callback(element)
    }
    return () => {
      if (elements.get(itemId) === element) elements.delete(itemId)
    }
  }

  /** 在节点已登记时立即回调，否则等待后续渲染登记。 */
  function whenAvailable(itemId: string, callback: (element: HTMLElement) => void): () => void {
    const existing = elements.get(itemId)
    if (existing) {
      callback(existing)
      return () => {}
    }
    let callbacks = pending.get(itemId)
    if (!callbacks) {
      callbacks = new Set()
      pending.set(itemId, callbacks)
    }
    callbacks.add(callback)
    return () => {
      const current = pending.get(itemId)
      if (!current) return
      current.delete(callback)
      if (current.size === 0) pending.delete(itemId)
    }
  }

  const host: SettingsTargetHost = { register, whenAvailable }
  provide(SETTINGS_TARGET_HOST, host)

  /** 取消当前等待目标出现的回调。 */
  function cancelPending(): void {
    pendingCancel?.()
    pendingCancel = null
  }

  /** 移除当前目标的动画监听与高亮状态。 */
  function clearHighlight(): void {
    if (!highlightedElement) return
    const element = highlightedElement
    element.classList.remove(SETTINGS_JUMP_HIGHLIGHT_CLASS)
    if (animationHandler) {
      element.removeEventListener('animationend', animationHandler)
      element.removeEventListener('animationcancel', animationHandler)
      animationHandler = null
    }
    highlightedElement = null
    lastClearedHighlight = element
  }

  /** 归还为聚焦非交互设置项临时添加的 tabindex。 */
  function releaseTemporaryTabindex(): void {
    if (!temporaryTabindexElement) return
    temporaryTabindexElement.removeAttribute('tabindex')
    temporaryTabindexElement = null
  }

  /** 清理旧目标的全部视觉、等待与临时焦点状态。 */
  function resetTarget(): void {
    cancelPending()
    clearHighlight()
    releaseTemporaryTabindex()
  }

  /** 聚焦目标内第一个可交互控件；非交互项退化为容器聚焦并保留持久焦点环样式。 */
  function focusElement(element: HTMLElement): void {
    const focusable = element.matches(FOCUSABLE_SELECTOR)
      ? element
      : element.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
    if (focusable) {
      focusable.focus({ preventScroll: true })
      return
    }
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1')
      temporaryTabindexElement = element
    }
    element.focus({ preventScroll: true })
  }

  /** 为定位到的设置项播放 CSS 高亮，动画结束或取消事件负责清理 class。 */
  function highlightElement(element: HTMLElement): void {
    clearHighlight()
    const restart =
      lastClearedHighlight === element || element.classList.contains(SETTINGS_JUMP_HIGHLIGHT_CLASS)
    if (restart) {
      element.classList.remove(SETTINGS_JUMP_HIGHLIGHT_CLASS)
      // 同一节点在动画结束前再次被定位时，触发一次布局以重新启动 CSS 动画。
      void element.offsetWidth
    }
    lastClearedHighlight = null
    const onAnimationDone = (event: AnimationEvent): void => {
      if (event.target !== element) return
      element.classList.remove(SETTINGS_JUMP_HIGHLIGHT_CLASS)
      element.removeEventListener('animationend', onAnimationDone)
      element.removeEventListener('animationcancel', onAnimationDone)
      if (highlightedElement === element) highlightedElement = null
      if (animationHandler === onAnimationDone) animationHandler = null
    }
    animationHandler = onAnimationDone
    element.classList.add(SETTINGS_JUMP_HIGHLIGHT_CLASS)
    element.addEventListener('animationend', onAnimationDone)
    element.addEventListener('animationcancel', onAnimationDone)
    highlightedElement = element
  }

  /** 滚动到目标并依次完成聚焦与高亮，两个反馈互不替代。 */
  function revealElement(element: HTMLElement): void {
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollIntoView?.({
      block: 'center',
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
    focusElement(element)
    highlightElement(element)
  }

  watch(
    () => {
      const target = options.target()
      return target ? ([target.page, target.item] as const) : null
    },
    (next) => {
      const id = ++requestId
      resetTarget()
      if (!next) return
      const [page, item] = next
      if (!item) return
      void nextTick(() => {
        if (id !== requestId) return
        const current = options.target()
        if (!current || current.page !== page || current.item !== item) return
        pendingCancel = whenAvailable(item, (element) => {
          pendingCancel = null
          if (id !== requestId) return
          revealElement(element)
        })
      })
    },
    { flush: 'post', immediate: true },
  )

  onBeforeUnmount(resetTarget)
}
