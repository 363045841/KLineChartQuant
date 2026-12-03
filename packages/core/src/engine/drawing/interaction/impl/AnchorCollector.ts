/** 多锚点工具的锚点累积：所需数量直接取图元种类声明。 */
import type { ResolvedInteractionAnchor } from '../../geometry/types.js'
import { getDrawingInputAnchorCount } from '../../model/impl/materializeAnchors.js'
import type { DrawingKind } from '../../types.js'

/**
 * Accumulates pointer anchors until the required count is reached for a given tool.
 * Single-anchor tools are not managed here — they create immediately on first click.
 */
export class AnchorCollector {
  pendingAnchors: ResolvedInteractionAnchor[] = []

  /** 该种类创建时需要点击的锚点数量。 */
  getRequiredCount(kind: DrawingKind): 1 | 2 | 3 {
    return getDrawingInputAnchorCount(kind)
  }

  /** 最近落下的锚点：后续锚点的锁角参考点。 */
  getLast(): ResolvedInteractionAnchor | undefined {
    return this.pendingAnchors.at(-1)
  }

  /**
   * Add an anchor for the given tool.
   * @returns the full anchor list if the required count is reached (caller should create drawing),
   *          or null if still accumulating.
   */
  addAnchor(anchor: ResolvedInteractionAnchor, kind: DrawingKind): ResolvedInteractionAnchor[] | null {
    const required = this.getRequiredCount(kind)

    this.pendingAnchors.push(anchor)

    if (this.pendingAnchors.length >= required) {
      const result = [...this.pendingAnchors]
      this.pendingAnchors = []
      return result
    }

    return null
  }

  /** 清空累积的锚点 */
  reset(): void {
    this.pendingAnchors = []
  }
}
