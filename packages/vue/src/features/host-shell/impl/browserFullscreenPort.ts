/**
 * 浏览器 Fullscreen API 端口实现；把 document 级全屏状态封装为可替换依赖。
 */
import type { BrowserFullscreenPort } from '../types.js'

/**
 * 创建浏览器全屏端口；SSR 环境下返回不可用端口，避免依赖 DOM。
 *
 * @param doc - 浏览器 document，缺省取全局 document
 * @returns 浏览器全屏端口
 */
export function createBrowserFullscreenPort(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): BrowserFullscreenPort {
  return {
    get supported() {
      return (
        doc !== undefined &&
        doc.fullscreenEnabled === true &&
        typeof doc.documentElement?.requestFullscreen === 'function'
      )
    },
    get active() {
      return doc !== undefined && doc.fullscreenElement !== null
    },
    request() {
      const element = doc?.documentElement
      if (!doc || !element || typeof element.requestFullscreen !== 'function') {
        return Promise.reject(new Error('Fullscreen API is unavailable in this environment.'))
      }
      return element.requestFullscreen()
    },
    exit() {
      if (!doc || typeof doc.exitFullscreen !== 'function') {
        return Promise.reject(new Error('Fullscreen API is unavailable in this environment.'))
      }
      return doc.exitFullscreen()
    },
    subscribe(listener) {
      if (!doc) return () => {}
      doc.addEventListener('fullscreenchange', listener)
      return () => doc.removeEventListener('fullscreenchange', listener)
    },
  }
}
