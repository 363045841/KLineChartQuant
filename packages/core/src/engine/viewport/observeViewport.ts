/** 将容器尺寸观察解析为有效测量并上报；DOM 滚动不由本模块回读。 */

import { parseViewportMeasurement, type ViewportMeasurement } from '../state/viewportState.js'

/**
 * 观察容器布局尺寸；只有完整有效尺寸才上报，隐藏或折叠时上报 null。
 * @param container 图表滚动容器
 * @param onMeasure 测量变化回调；null 表示当前不可测量
 * @returns 卸载时释放观察器的清理函数
 */
export function observeViewport(
  container: HTMLElement,
  onMeasure: (measurement: ViewportMeasurement | null) => void,
): () => void {
  const publish = (width: number, height: number, dpr: number): void => {
    onMeasure(parseViewportMeasurement(Math.round(width), Math.round(height), dpr))
  }
  publish(container.clientWidth, container.clientHeight, 0)

  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(([entry]) => {
          if (!entry) return
          const physical = entry.devicePixelContentBoxSize?.[0]?.inlineSize
          const logical = entry.contentBoxSize?.[0]?.inlineSize
          const dpr =
            physical !== undefined && logical && logical > 0
              ? Math.round((physical / logical) * 64) / 64
              : 0
          publish(entry.contentRect.width, entry.contentRect.height, dpr)
        })
  if (observer) {
    try {
      observer.observe(container, { box: 'device-pixel-content-box' })
    } catch {
      observer.observe(container)
    }
  }
  return () => {
    observer?.disconnect()
  }
}
