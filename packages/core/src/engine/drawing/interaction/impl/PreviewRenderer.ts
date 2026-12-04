/** 预览只构造统一图形模型；锚点使用公开坐标服务已经解析的绝对时间。 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import { DEFAULT_DRAWING_FILL_OPACITY } from '@/foundation/tokens/index.js'
import type { InteractionDrawingAnchor } from '../../geometry/types.js'
import { drawingSupportsFill } from '../../model/impl/drawingKindSpecs.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { AnchorSlot } from '../../shape/types.js'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay.js'
import type {
  DrawingKind,
  DrawingObject,
  DrawingWorkspaceId,
  PersistedDrawingAnchor,
} from '../../types.js'
import type { DrawingToolId } from '../types.js'
import { isDrawingToolId } from './toolConfig.js'

/** 把一次落点按输入槽位转换为持久锚点；预览沿用同一坐标语义。 */
function toPersistedAnchor(
  anchor: InteractionDrawingAnchor,
  slot: AnchorSlot,
  index: number,
): PersistedDrawingAnchor {
  const id = `${PREVIEW_ID}-a${index}`
  if (slot.storage === 'horizontal') {
    return { id, type: 'horizontal', price: anchor.price }
  }
  if (slot.storage === 'vertical') {
    return { id, type: 'vertical', time: anchor.time }
  }
  return { id, type: 'point', time: anchor.time, price: anchor.price }
}

/** 预览样式取形状自身的默认样式；支持填充的种类补上缺省透明度。 */
function previewStyle(kind: DrawingKind): DrawingStyle {
  const style = requireDrawingType(kind).styleSpec().defaults()
  return drawingSupportsFill(kind)
    ? { ...style, fillOpacity: DEFAULT_DRAWING_FILL_OPACITY }
    : style
}

/**
 * 构造预览图元。
 *
 * 交互层只负责收集输入；预览把「已落锚点 + 当前指针」按输入槽位截断后交给形状，
 * 形状能画多少就画多少。没有数量分支，也没有借用其他 kind 的假预览。
 */
export class PreviewRenderer {
  /**
   * @param activeTool 当前绘图工具
   * @param pendingAnchors 已落下的输入锚点
   * @param currentAnchor 当前指针锚点
   * @param paneId 目标 Pane
   * @param workspaceId 工作区
   * @param symbolKey 标的身份
   */
  buildPreview(
    activeTool: DrawingToolId,
    pendingAnchors: InteractionDrawingAnchor[],
    currentAnchor: InteractionDrawingAnchor,
    paneId: string,
    workspaceId: DrawingWorkspaceId,
    symbolKey?: string,
  ): DrawingObject | null {
    if (!isDrawingToolId(activeTool)) return null
    const kind = activeTool
    const type = requireDrawingType(kind)
    const spec = type.anchorSpec()
    const identity = symbolKey === undefined ? {} : { symbolKey }

    if (spec.inputs.length === 1) {
      const anchors = [toPersistedAnchor(currentAnchor, spec.inputs[0]!, 0)]
      return {
        id: PREVIEW_ID,
        kind,
        paneId,
        visible: true,
        anchors: this.materializeIfComplete(kind, anchors),
        params: { ...type.params.defaults() },
        labels: type.defaultLabels() ?? {},
        style: previewStyle(kind),
        ...identity,
      }
    }

    if (pendingAnchors.length === 0) return null
    const inputs = [...pendingAnchors, currentAnchor].slice(0, spec.inputs.length)
    const anchors = inputs.map((anchor, index) =>
      toPersistedAnchor(anchor, spec.inputs[index]!, index),
    )
    return {
      id: PREVIEW_ID,
      kind,
      paneId,
      visible: true,
      anchors: this.materializeIfComplete(kind, anchors),
      params: { ...type.params.defaults() },
      labels: type.defaultLabels() ?? {},
      style: previewStyle(kind),
      ...identity,
    }
  }

  /** 输入数量达到形状声明时补齐持久锚点；否则保留已落点让形状画部分几何。 */
  private materializeIfComplete(
    kind: DrawingKind,
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
  ): PersistedDrawingAnchor[] {
    const spec = requireDrawingType(kind).anchorSpec()
    if (anchors.length !== spec.inputs.length) return [...anchors]
    let next = 0
    return spec.materialize(anchors, () => `${PREVIEW_ID}-m${next++}`)
  }
}
