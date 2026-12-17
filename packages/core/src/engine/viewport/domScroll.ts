/** 视口到原生滚动容器的单向输出；不观察、不回读、不确认。 */

/**
 * 把派生出的滚动位置和内容宽度写入 DOM。
 * @param container 滚动容器
 * @param targetScrollLeft 由视口投影得到的 CSS 像素位置
 * @param content 需要同步宽度的滚动内容
 */
export function syncDomScroll(
  container: HTMLElement | null,
  targetScrollLeft: number,
  content?: { element: HTMLElement; width: number },
): void {
  if (!container) return
  if (content && content.element.style.width !== `${content.width}px`) {
    content.element.style.width = `${content.width}px`
  }
  if (container.scrollLeft !== targetScrollLeft) container.scrollLeft = targetScrollLeft
}
