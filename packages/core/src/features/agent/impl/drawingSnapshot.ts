/**
 * 图元快照投影：把绘图文档对象收敛成 Agent 可读的结构。
 *
 * 视图字段直接从领域 DrawingObject 派生，只把落点换成显示行、锚点时间换成 RFC 3339；
 * 不在 Agent 侧维护第二份字段清单，领域新增字段自动出现在快照里。
 */
import type { DrawingObject } from '@/engine/drawing/index.js'
import { drawingSlotAxes } from '@/engine/drawing/index.js'
import type { ChartAgentDrawingSnapshot, ChartAgentDrawingView } from '../types.js'

/**
 * 投影单个图元的锚点。
 *
 * 只输出该 kind 真正使用的坐标轴：垂直线没有价格，水平线没有时间，
 * 这样读到的对象可以原样写回。
 *
 * @param drawing 图元对象
 * @param formatAnchorTime 时间戳 → RFC 3339
 * @returns 按轴裁剪过的锚点数组
 */
function projectAnchors(
  drawing: DrawingObject,
  formatAnchorTime: (timestamp: number) => string,
): ReadonlyArray<{ readonly time?: string; readonly price?: number }> {
  const axes = drawingSlotAxes(drawing.kind)
  return Object.freeze(
    drawing.anchors.map((anchor, index) => {
      const slot = axes[index]
      return Object.freeze({
        ...(slot?.time && typeof anchor.time === 'number' && Number.isFinite(anchor.time)
          ? { time: formatAnchorTime(anchor.time) }
          : {}),
        ...(slot?.price ? { price: anchor.price } : {}),
      })
    }),
  )
}

/**
 * 把领域图元投影为 Agent 快照。
 *
 * @param drawing 图元对象
 * @param row 图元所在显示行（0 是最上面一行）
 * @param formatAnchorTime 时间戳 → RFC 3339
 * @returns 不含当前周期可见性的文档快照
 */
export function projectDrawingSnapshot(
  drawing: DrawingObject,
  row: number,
  formatAnchorTime: (timestamp: number) => string,
): ChartAgentDrawingSnapshot {
  const {
    paneId: _paneId,
    workspaceId: _workspaceId,
    symbolKey: _symbolKey,
    ownerId: _ownerId,
    xloc: _xloc,
    anchors: _anchors,
    ...fields
  } = drawing
  return Object.freeze({
    ...fields,
    ...(drawing.labels === undefined
      ? {}
      : {
          labels: Object.freeze(
            Object.fromEntries(
              Object.entries(drawing.labels).flatMap(([target, label]) =>
                label ? [[target, Object.freeze({ ...label })]] : [],
              ),
            ),
          ),
        }),
    params: Object.freeze({ ...drawing.params }),
    style: Object.freeze({ ...drawing.style }),
    ...(drawing.text === undefined ? {} : { text: Object.freeze({ ...drawing.text }) }),
    ...(drawing.timeframeVisibility === undefined
      ? {}
      : { timeframeVisibility: Object.freeze({ ...drawing.timeframeVisibility }) }),
    row,
    anchors: projectAnchors(drawing, formatAnchorTime),
  })
}

/**
 * 在文档快照上补当前周期的可见性，得到工具返回值。
 *
 * @param snapshot 文档快照
 * @param visibleInCurrentPeriod 当前周期是否显示该图元
 * @returns 冻结的图元视图
 */
export function toDrawingView(
  snapshot: ChartAgentDrawingSnapshot,
  visibleInCurrentPeriod: boolean,
): ChartAgentDrawingView {
  return Object.freeze({ ...snapshot, visibleInCurrentPeriod })
}
