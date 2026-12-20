/** 轴列绘制：把布局结果重放为绘制原语，是标签模块唯一接触像素的地方。 */

import { alignToPhysicalPixelCenter, roundToPhysicalPixel } from '@/foundation/utils/pixelAlign.js'
import { primitiveSink } from '@/rendering/primitives/impl/paint.js'
import type { PaintPrimitive } from '@/rendering/primitives/types.js'
import type { PlacedAxisLabel } from '../types.js'
import { axisLabelFont } from './metrics.js'

/**
 * 在单条轴画布上绘制已布局的标签。
 *
 * @param ctx 目标轴 canvas 的 2D 上下文
 * @param labels 布局结果（底色块与文字均已定位）
 * @param dpr 设备像素比
 */
export function paintAxisLabels(
  ctx: CanvasRenderingContext2D,
  labels: readonly PlacedAxisLabel[],
  dpr: number,
): void {
  const commands: PaintPrimitive[] = []
  for (const label of labels) {
    if (label.box !== null) {
      const { box } = label
      commands.push({
        kind: 'rect',
        x: roundToPhysicalPixel(box.x, dpr),
        y: roundToPhysicalPixel(box.y, dpr),
        width: roundToPhysicalPixel(box.width, dpr),
        height: roundToPhysicalPixel(box.height, dpr),
        color: box.color,
      })
    }
    for (const line of label.text) {
      commands.push({
        kind: 'text',
        text: line.text,
        x: roundToPhysicalPixel(line.x, dpr),
        y: alignToPhysicalPixelCenter(line.y, dpr),
        font: axisLabelFont(line.bold),
        color: line.color,
        opacity: line.opacity,
        align: 'center',
        baseline: 'middle',
      })
    }
  }
  primitiveSink()(ctx, commands, dpr)
}
