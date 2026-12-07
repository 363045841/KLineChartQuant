/**
 * 共享坐标槽位：槽位用 `sharedWith` 声明时间或价格跟随另一个槽位。
 *
 * 创建、补齐、导入与拖拽都调用这一份同步，形状本身不再复制坐标：
 * - 普通写入以源槽位为准；
 * - 拖拽以被拖槽位为准，拖从属槽位时反向写回源槽位。
 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { PersistedDrawingAnchor } from '../types.js'
import type { AnchorSpec, DrawingType } from './types.js'

/** Apply the same anchor constraints to direct editing and pointer dragging. */
export function constrainDrawingAnchors(type: DrawingType, anchors: PersistedDrawingAnchor[], writerIndex?: number): PersistedDrawingAnchor[] {
  type.constrain?.(anchors)
  if (writerIndex !== undefined) type.constrainAnchorDrag?.(writerIndex, anchors)
  return syncSharedAnchors(type.anchorSpec(), anchors, writerIndex)
}

/** 可共享的坐标轴。 */
type SharedAxis = 'time' | 'price'

/** 一根轴的读写规则；水平锚点没有时间，垂直锚点没有价格。 */
interface AxisAccess {
  read(anchor: PersistedDrawingAnchor): number | string | null
  write(anchor: PersistedDrawingAnchor, value: number | string): PersistedDrawingAnchor
}

const AXES: Record<SharedAxis, AxisAccess> = {
  time: {
    read: (anchor) => (anchor.type === 'horizontal' ? null : (anchor.time ?? null)),
    write: (anchor, value) => {
      if (anchor.type === 'point') return { ...anchor, time: value }
      if (anchor.type === 'vertical') return { ...anchor, time: value }
      return anchor
    },
  },
  price: {
    read: (anchor) => (anchor.type === 'vertical' ? null : (anchor.price ?? null)),
    write: (anchor, value) => {
      if (typeof value !== 'number') return anchor
      if (anchor.type === 'point') return { ...anchor, price: value }
      if (anchor.type === 'horizontal') return { ...anchor, price: value }
      return anchor
    },
  },
}

/** 同一轴上的链接；source 是坐标的事实来源。 */
interface SharedLink {
  readonly follower: number
  readonly source: number
  readonly axis: SharedAxis
}

/**
 * 按槽位声明的 `sharedWith` 同步共享坐标。
 *
 * @param spec 形状锚点契约
 * @param anchors 当前锚点
 * @param writerIndex 正在拖拽的锚点下标；缺省表示普通写入
 * @returns 同步后的新锚点数组，不修改入参
 */
export function syncSharedAnchors(
  spec: AnchorSpec,
  anchors: readonly PersistedDrawingAnchor[],
  writerIndex?: number,
): PersistedDrawingAnchor[] {
  const roleIndex = new Map(spec.slots.map((slot, index) => [slot.role, index]))
  const links: SharedLink[] = []
  // 拖从属槽位时，源槽位要改成被拖槽位的新值；先收集再统一写回。
  const canonical = new Map<string, number | string>()

  for (const [index, slot] of spec.slots.entries()) {
    const shared = slot.sharedWith
    if (shared === undefined) continue
    for (const axis of ['time', 'price'] as const) {
      const sourceRole = shared[axis]
      if (sourceRole === undefined) continue
      const source = roleIndex.get(sourceRole)
      if (source === undefined) {
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_PARAM,
          `Anchor slot '${slot.role}' shares ${axis} with unknown slot '${sourceRole}'.`,
        )
      }
      links.push({ follower: index, source, axis })
      if (writerIndex !== index) continue
      const anchor = anchors[index]
      if (!anchor) continue
      const value = AXES[axis].read(anchor)
      if (value !== null) canonical.set(`${axis}:${source}`, value)
    }
  }

  if (links.length === 0) return [...anchors]

  const next = [...anchors]
  for (const { follower, source, axis } of links) {
    const access = AXES[axis]
    const sourceAnchor = anchors[source]
    const value =
      canonical.get(`${axis}:${source}`) ?? (sourceAnchor ? access.read(sourceAnchor) : null)
    if (value === null) continue
    const currentSource = next[source]
    if (currentSource) next[source] = access.write(currentSource, value)
    if (follower === writerIndex) continue
    const currentFollower = next[follower]
    if (currentFollower) next[follower] = access.write(currentFollower, value)
  }
  return next
}
