/** 原生滚动条自动隐藏：滚动期间标记滚动容器，停止后移除标记恢复透明滑块。 */
export const SCROLLBAR_HIDE_DELAY_MS = 700

const ACTIVE_CLASS = 'klc-scrollbar-active'
const installedDocuments = new WeakSet<Document>()
const hideTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>()

/** 从滚动事件解析真正滚动的元素；根滚动统一归到 scrollingElement。 */
function resolveScrollTarget(event: Event, ownerDocument: Document): Element | null {
  if (event.target instanceof Element) return event.target
  if (event.target === ownerDocument) return ownerDocument.scrollingElement
  return null
}

/** 为文档安装一次捕获期滚动监听，供所有原生滚动容器共享自动隐藏状态。 */
export function installScrollbarAutoHide(
  ownerDocument: Document | undefined = typeof document === 'undefined' ? undefined : document,
): void {
  if (!ownerDocument || installedDocuments.has(ownerDocument)) return
  installedDocuments.add(ownerDocument)
  ownerDocument.addEventListener(
    'scroll',
    (event) => {
      const target = resolveScrollTarget(event, ownerDocument)
      if (!target) return
      target.classList.add(ACTIVE_CLASS)
      const timer = hideTimers.get(target)
      if (timer) clearTimeout(timer)
      hideTimers.set(
        target,
        setTimeout(() => {
          target.classList.remove(ACTIVE_CLASS)
          hideTimers.delete(target)
        }, SCROLLBAR_HIDE_DELAY_MS),
      )
    },
    { capture: true, passive: true },
  )
}
