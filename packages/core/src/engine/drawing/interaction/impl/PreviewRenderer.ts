/** 预览只构造统一图形模型，锚点使用公开坐标服务已经解析的绝对时间。 */
import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import { DEFAULT_DRAWING_FILL_OPACITY } from '@/foundation/tokens/index.js'
import type { InteractionDrawingAnchor } from '../../geometry/types.js'
import {
  drawingAnchorAxes,
  drawingKindDefaultLabels,
  drawingKindDefaultParams,
  isFilledDrawingKind,
} from '../../model/impl/drawingKindSpecs.js'
import { materializeDrawingAnchors } from '../../model/impl/materializeAnchors.js'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay.js'
import type { DrawingObject, DrawingKind, DrawingWorkspaceId } from '../../types.js'
import type { DrawingToolId } from '../types.js'
import { drawingToolStyle } from './drawingToolStyle.js'
import { getDrawingInputAnchorCount } from '../../model/impl/materializeAnchors.js'
import { isDrawingToolId } from './toolConfig.js'

/** 预览沿用工具自身的线型；通道类额外给出填充透明度，不改变描边样式。 */
function previewStyle(withFill: boolean): DrawingStyle {
  const style = drawingToolStyle()
  return withFill ? { ...style, fillOpacity: DEFAULT_DRAWING_FILL_OPACITY } : style
}

/**
 * Constructs preview DrawingObject instances for various tool types.
 * Pure construction — no side effects, no adapter calls.
 */
export class PreviewRenderer {
  /**
   * Build a preview drawing from the current tool state and pointer anchor.
   * @returns a preview DrawingObject, or null if the state is insufficient for a preview.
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
    const anchorCount = getDrawingInputAnchorCount(kind)
    const identity = symbolKey === undefined ? {} : { symbolKey }

    if (anchorCount === 1) {
      return {
        ...this.buildSingleAnchorPreview(kind, currentAnchor, paneId),
        workspaceId,
        ...identity,
      }
    }

    if (anchorCount === 2) {
      if (pendingAnchors.length < 1) return null
      return {
        ...this.buildDoubleAnchorPreview(kind, pendingAnchors[0]!, currentAnchor, paneId),
        workspaceId,
        ...identity,
      }
    }

    // Triple anchor tools
    const preview = this.buildTripleAnchorPreview(kind, pendingAnchors, currentAnchor, paneId)
    return preview ? { ...preview, workspaceId, ...identity } : null
  }

  /** 单锚点工具预览：按种类声明决定锚点轴线与默认标签。 */
  private buildSingleAnchorPreview(
    kind: DrawingKind,
    anchor: InteractionDrawingAnchor,
    paneId: string,
  ): DrawingObject {
    const axes = drawingAnchorAxes(kind)
    const anchorId = `${PREVIEW_ID}-a`
    const labels = drawingKindDefaultLabels(kind)
    return {
      id: PREVIEW_ID,
      kind,
      paneId,
      visible: true,
      anchors: [
        !axes.price
          ? { id: anchorId, type: 'vertical', time: anchor.time! }
          : !axes.time
            ? { id: anchorId, type: 'horizontal', price: anchor.price }
            : { id: anchorId, type: 'point', time: anchor.time, price: anchor.price },
      ],
      params: drawingKindDefaultParams(kind),
      ...(labels === undefined ? {} : { labels }),
      style: previewStyle(false),
    }
  }

  /** 双锚点工具预览：两个锚点之间的虚线，填充与缺省参数由种类声明给出；矩形等物化图元在此补齐全部锚点。 */
  private buildDoubleAnchorPreview(
    kind: DrawingKind,
    first: InteractionDrawingAnchor,
    second: InteractionDrawingAnchor,
    paneId: string,
  ): DrawingObject {
    const labels = drawingKindDefaultLabels(kind)
    let derivedId = 0
    return {
      id: PREVIEW_ID,
      kind,
      paneId,
      visible: true,
      anchors: materializeDrawingAnchors(
        kind,
        [
          {
            id: `${PREVIEW_ID}-a`,
            time: first.time,
            price: first.price,
          },
          {
            id: `${PREVIEW_ID}-b`,
            time: second.time,
            price: second.price,
          },
        ],
        () => `${PREVIEW_ID}-d${derivedId++}`,
      ),
      params: drawingKindDefaultParams(kind),
      ...(labels === undefined ? {} : { labels }),
      style: previewStyle(isFilledDrawingKind(kind)),
    }
  }

  /**
   * 三锚点工具预览：
   * - pending 数 = 0 → 无法预览，返回 null
   * - pending 数 = 1 → 暂以趋势线（双锚点）形式显示前两个点
   * - pending 数 ≥ 2 → 物化出全部持久化锚点后预览
   */
  private buildTripleAnchorPreview(
    kind: DrawingKind,
    pendingAnchors: InteractionDrawingAnchor[],
    currentAnchor: InteractionDrawingAnchor,
    paneId: string,
  ): DrawingObject | null {
    if (pendingAnchors.length === 0) return null

    if (pendingAnchors.length === 1) {
      // Need 3 anchors but only have 1 pending — render as a trend-line segment (2 anchors)
      // so the user can see what they're drawing before placing the 3rd point
      return {
        id: PREVIEW_ID,
        kind: 'trend-line',
        paneId,
        visible: true,
        anchors: [
          {
            id: `${PREVIEW_ID}-a`,
            time: pendingAnchors[0]!.time,
            price: pendingAnchors[0]!.price,
          },
          {
            id: `${PREVIEW_ID}-b`,
            time: currentAnchor.time,
            price: currentAnchor.price,
          },
        ],
        params: {},
        style: previewStyle(false),
      }
    }

    // pendingAnchors.length >= 2 — materialize the full persisted anchors for preview
    const labels = drawingKindDefaultLabels(kind)
    let derivedId = 0
    const anchors = materializeDrawingAnchors(
      kind,
      [
        {
          id: `${PREVIEW_ID}-a`,
          time: pendingAnchors[0]!.time,
          price: pendingAnchors[0]!.price,
        },
        {
          id: `${PREVIEW_ID}-b`,
          time: pendingAnchors[1]!.time,
          price: pendingAnchors[1]!.price,
        },
        {
          id: `${PREVIEW_ID}-c`,
          time: currentAnchor.time,
          price: currentAnchor.price,
        },
      ],
      () => `${PREVIEW_ID}-x${derivedId++}`,
    )

    return {
      id: PREVIEW_ID,
      kind,
      paneId,
      visible: true,
      anchors,
      params: drawingKindDefaultParams(kind),
      ...(labels === undefined ? {} : { labels }),
      style: previewStyle(isFilledDrawingKind(kind)),
    }
  }
}
