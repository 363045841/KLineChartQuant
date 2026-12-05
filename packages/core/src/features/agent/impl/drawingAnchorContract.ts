/**
 * 图元锚点契约的唯一文案来源：数量与每个输入锚点的坐标轴都取自已注册的形状声明。
 *
 * 工具描述和领域校验共用同一份轴列表，避免“描述说一套、校验做另一套”；
 * 多轴混合工具（例如价格-only 的 stop）也能被准确表达。
 */

import type { DrawingKind } from '@/engine/drawing/index.js'
import {
  AGENT_DRAWING_KINDS,
  type DrawingInputAnchorAxes,
  drawingInputAxes,
} from '@/engine/drawing/index.js'

/** 单个输入锚点轴的短语。 */
function axisLabel(axes: DrawingInputAnchorAxes): string {
  if (axes.time && axes.price) return 'time and price'
  return axes.time ? 'time only' : 'price only'
}

/**
 * 单个种类的锚点形状，例如 `2 anchors with time and price`。
 *
 * 所有输入锚点轴一致时保持紧凑写法；混合轴时按位置列出。
 *
 * @param kind 图元种类
 * @returns 数量与逐位坐标轴说明
 */
export function describeDrawingAnchorShape(kind: DrawingKind): string {
  const axes = drawingInputAxes(kind)
  const count = axes.length
  const first = axes[0]
  const uniform = axes.every(
    (entry) => first !== undefined && entry.time === first.time && entry.price === first.price,
  )
  const countLabel = `${count} anchor${count > 1 ? 's' : ''}`
  if (uniform && first) return `${countLabel} with ${axisLabel(first)}`
  return `${countLabel}: ${axes.map(axisLabel).join(', ')}`
}

/**
 * 全部种类按相同形状分组的紧凑说明，用于工具描述。
 *
 * @returns 形如 `vertical-line: 1 anchor (time); ...` 的一段文本
 */
export function describeDrawingAnchorContract(): string {
  const groups = new Map<string, string[]>()
  for (const kind of AGENT_DRAWING_KINDS) {
    const shape = describeDrawingAnchorShape(kind)
    groups.set(shape, [...(groups.get(shape) ?? []), kind])
  }
  return [...groups].map(([shape, kinds]) => `${kinds.join(', ')}: ${shape}`).join('; ')
}
