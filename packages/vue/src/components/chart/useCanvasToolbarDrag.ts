/**
 * Canvas 浮动工具栏拖拽：默认保持 CSS 居中，首次拖动换算成容器内坐标，
 * 之后按指针位移移动并夹在定位容器内。
 *
 * 指针捕获由 usePointerDragSession 统一管理；本模块只负责基线、坐标换算与越界回收。
 */
import type { PointerDragSession } from '@vue-src/composables/ui/usePointerDragSession.js'
import { usePointerDragSession } from '@vue-src/composables/ui/usePointerDragSession.js'
import {
  type CSSProperties,
  type ComputedRef,
  computed,
  type InjectionKey,
  onScopeDispose,
  type Ref,
  shallowRef,
  watch,
} from 'vue'

type PointerDragHandle = ReturnType<typeof usePointerDragSession>
type ToolbarPosition = { readonly left: number; readonly top: number }

/** 工具栏拖拽控制器：卡片只负责唤起，坐标与夹紧全部在 stack 上完成。 */
export interface CanvasToolbarDrag {
  readonly dragStyle: ComputedRef<CSSProperties>
  readonly dragging: Readonly<PointerDragHandle['dragging']>
  startDrag(event: PointerEvent): void
  drag(event: PointerEvent): void
  stopDrag(event?: PointerEvent): void
}

/** 工具栏卡片注入拖拽能力的键；没有提供者时不渲染拖动手柄。 */
export const CANVAS_TOOLBAR_DRAG_KEY: InjectionKey<CanvasToolbarDrag> = Symbol('canvas-toolbar-drag')

/**
 * 绑定 Canvas 工具栏拖拽。
 * @param stack 承载定位的工具栏栈元素
 * @returns 位置样式、拖拽状态与 pointer 处理器
 */
export function useCanvasToolbarDrag(stack: Readonly<Ref<HTMLElement | null>>): CanvasToolbarDrag {
  const position = shallowRef<ToolbarPosition | null>(null)
  const { dragging, begin, move, end } = usePointerDragSession(() => stack.value)
  /** 拖动基准：会话起点与按下时的实际位置。 */
  let baseline: { session: PointerDragSession; left: number; top: number } | undefined

  const dragStyle = computed(() =>
    position.value
      ? {
          left: `${position.value.left}px`,
          top: `${position.value.top}px`,
          transform: 'none',
        }
      : {},
  )

  /** 夹紧到定位容器内；未拖动过时不写坐标，保持 CSS 居中。 */
  function moveTo(left: number, top: number): void {
    const element = stack.value
    const parent = element?.offsetParent
    if (!element || !(parent instanceof HTMLElement)) return
    const rect = element.getBoundingClientRect()
    const maxLeft = Math.max(0, parent.clientWidth - rect.width)
    const maxTop = Math.max(0, parent.clientHeight - rect.height)
    const next = {
      left: Math.max(0, Math.min(left, maxLeft)),
      top: Math.max(0, Math.min(top, maxTop)),
    }
    if (position.value?.left !== next.left || position.value?.top !== next.top) position.value = next
  }

  /** 左键或主触点按下时记录当前位置，避免从居中布局开始拖动时跳变。 */
  function startDrag(event: PointerEvent): void {
    const element = stack.value
    const parent = element?.offsetParent
    if (!element || !(parent instanceof HTMLElement) || event.button !== 0 || event.isPrimary === false)
      return
    const session = begin(event)
    if (!session) return
    event.preventDefault()
    const bounds = parent.getBoundingClientRect()
    const rect = element.getBoundingClientRect()
    baseline = {
      session,
      left: rect.left - bounds.left - parent.clientLeft,
      top: rect.top - bounds.top - parent.clientTop,
    }
    moveTo(baseline.left, baseline.top)
  }

  /** 只消费当前捕获指针，指针移出工具栏后仍可连续拖动。 */
  function drag(event: PointerEvent): void {
    const session = move(event)
    if (!session || !baseline || baseline.session.pointerId !== session.pointerId) return
    moveTo(
      baseline.left + event.clientX - session.startX,
      baseline.top + event.clientY - session.startY,
    )
  }

  /** 结束拖动并清掉基准；释放捕获由会话统一处理。 */
  function stopDrag(event?: PointerEvent): void {
    baseline = undefined
    end(event)
  }

  /** 容器或工具栏尺寸变化后收回越界位置。 */
  function keepInBounds(): void {
    if (position.value) moveTo(position.value.left, position.value.top)
  }

  watch(
    stack,
    (element, _previous, cleanup) => {
      const parent = element?.offsetParent
      if (!element || !(parent instanceof HTMLElement)) return
      const ownerWindow = element.ownerDocument.defaultView
      const observer = new ResizeObserver(keepInBounds)
      observer.observe(element)
      observer.observe(parent)
      ownerWindow?.addEventListener('resize', keepInBounds)
      cleanup(() => {
        stopDrag()
        observer.disconnect()
        ownerWindow?.removeEventListener('resize', keepInBounds)
      })
    },
    { flush: 'post' },
  )
  onScopeDispose(() => stopDrag())

  return { dragStyle, dragging, startDrag, drag, stopDrag }
}
