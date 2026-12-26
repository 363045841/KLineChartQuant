/** 图标显式尺寸契约：调用方通过 size 覆盖网格默认尺寸，由图标组件统一写入根节点。 */
import type { CSSProperties } from 'vue'

/**
 * 将显式像素尺寸转换为根 SVG 内联样式。
 *
 * @param size 图标尺寸像素值；未指定时使用图标网格默认尺寸
 * @returns 尺寸样式；未指定尺寸时为 undefined
 */
export function resolveIconSizeStyle(size: number | undefined): CSSProperties | undefined {
  return size === undefined ? undefined : { width: `${size}px`, height: `${size}px` }
}
