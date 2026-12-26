import type { CSSProperties } from 'vue'
import { OVERLAY_VIEWPORT_INSET } from './overlayGeometry.js'
import type { AnchoredPlacement } from './types.js'

type FloatingBackend = Pick<
  typeof import('@floating-ui/dom'),
  'autoUpdate' | 'computePosition' | 'flip' | 'offset' | 'shift' | 'size'
>

/** 零尺寸虚拟参考点；Floating UI 只读取它的矩形，不要求真实元素。 */
export interface PointReference {
  getBoundingClientRect(): DOMRect
}

interface FloatingPositionOptions {
  reference: Element | PointReference
  panel: HTMLElement
  placement: AnchoredPlacement
  align: 'start' | 'center'
  offset: number
  matchTriggerWidth: boolean
  flip?: boolean
  maxHeight?: string
  apply(style: CSSProperties): void
  onError(error: unknown): void
}

/** 显式方向落到 floating-ui 的同侧；row 对齐由 align 决定（菜单贴起点，提示居中）。 */
const FLOATING_PLACEMENT = {
  start: {
    auto: 'bottom-start',
    top: 'top-start',
    bottom: 'bottom-start',
    left: 'left-start',
    right: 'right-start',
  },
  center: {
    auto: 'bottom',
    top: 'top',
    bottom: 'bottom',
    left: 'left',
    right: 'right',
  },
} as const

async function loadBackend(): Promise<FloatingBackend> {
  const { autoUpdate, computePosition, flip, offset, shift, size } = await import(
    '@floating-ui/dom'
  )
  return { autoUpdate, computePosition, flip, offset, shift, size }
}

/** Import, observation and in-flight measurements share a single cancellation lifetime. */
export async function startFloatingPosition(
  options: FloatingPositionOptions,
  signal: AbortSignal,
  load: () => Promise<FloatingBackend> = loadBackend,
): Promise<void> {
  try {
    const backend = await load()
    if (signal.aborted) return
    let request = 0

    async function update(): Promise<void> {
      const current = ++request
      let constraints: CSSProperties = {}
      try {
        const position = await backend.computePosition(options.reference, options.panel, {
          strategy: 'fixed',
          placement: FLOATING_PLACEMENT[options.align][options.placement],
          middleware: [
            backend.offset(options.offset),
            options.placement === 'auto' || options.flip
              ? backend.flip({ padding: OVERLAY_VIEWPORT_INSET })
              : undefined,
            backend.shift({ padding: OVERLAY_VIEWPORT_INSET }),
            backend.size({
              padding: OVERLAY_VIEWPORT_INSET,
              apply({ availableHeight, rects }) {
                const height = `${Math.max(0, availableHeight)}px`
                constraints = {
                  maxHeight: options.maxHeight ? `min(${options.maxHeight}, ${height})` : height,
                  minWidth: options.matchTriggerWidth ? `${rects.reference.width}px` : undefined,
                }
              },
            }),
          ],
        })
        if (signal.aborted || current !== request) return
        options.apply({
          ...constraints,
          top: `${Math.round(position.y)}px`,
          left: `${Math.round(position.x)}px`,
        })
      } catch (error) {
        if (!signal.aborted && current === request) options.onError(error)
      }
    }

    const cleanup = backend.autoUpdate(options.reference, options.panel, () => {
      void update()
    })
    if (signal.aborted) cleanup()
    else signal.addEventListener('abort', cleanup, { once: true })
  } catch (error) {
    if (!signal.aborted) options.onError(error)
  }
}
