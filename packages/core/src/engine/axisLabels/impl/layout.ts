/**
 * 轴标签布局：锚点投影、统一的 1D 避让求解与边界约束。
 *
 * 布局只做几何决策，不接触画布；所有带底色标签（无论来源）走同一求解器，
 * 非底色刻度保留真实锚点、由底色块覆盖。输出是绘制阶段唯一消费的几何结果。
 */

import type {
  PlacedAxisLabel,
  PlacedAxisText,
  TimeAxisColumn,
  TimeAxisLabel,
  ValueAxisColumn,
  ValueAxisLabel,
} from '../types.js'
import { resolveValueLabelLines } from './measure.js'
import {
  AXIS_LABEL_FONT_SIZE,
  AXIS_TIME_TAG_PADDING,
  axisLineOffset,
  axisTagHeight,
  TIME_AXIS_EDGE_PADDING,
} from './metrics.js'
import { measureAxisText } from './text.js'

/** 单个带底色标签的避让输入：锚点、沿轴尺寸与输入顺序。 */
interface CollisionBox {
  readonly order: number
  readonly anchor: number
  readonly size: number
}

/** 值轴草稿：纯文字与底色块共享锚点，只有底色块参与避让。 */
interface ValueDraftBase {
  readonly order: number
  readonly label: ValueAxisLabel
  readonly lines: readonly string[]
  readonly anchor: number
}
interface ValueTextDraft extends ValueDraftBase {
  readonly boxed: false
}
interface ValueBoxDraft extends ValueDraftBase {
  readonly boxed: true
  readonly size: number
  readonly color: string
}
type ValueDraft = ValueTextDraft | ValueBoxDraft

/** 时间轴草稿：纯文字与底色块共享锚点，只有底色块参与水平避让。 */
interface TimeDraftBase {
  readonly order: number
  readonly label: TimeAxisLabel
  readonly anchor: number
}
interface TimeTextDraft extends TimeDraftBase {
  readonly boxed: false
}
interface TimeBoxDraft extends TimeDraftBase {
  readonly boxed: true
  readonly width: number
  readonly color: string
}
type TimeDraft = TimeTextDraft | TimeBoxDraft

/** 冲突盒的剩余容量选择：保留距离中线最近、能放下的标签，其余隐藏。 */
function fitBoxes(boxes: readonly CollisionBox[], min: number, max: number): readonly CollisionBox[] {
  const total = boxes.reduce((sum, box) => sum + box.size, 0)
  const extent = max - min
  if (total <= extent) return boxes
  const mid = (min + max) / 2
  const ranked = [...boxes].sort(
    (a, b) => Math.abs(a.anchor - mid) - Math.abs(b.anchor - mid) || a.order - b.order,
  )
  const kept: CollisionBox[] = []
  let used = 0
  for (const box of ranked) {
    if (used + box.size > extent) continue
    kept.push(box)
    used += box.size
  }
  return kept
}

/**
 * 求解一组带底色标签的无重叠中心：按锚点顺序做有界保序最小二乘拟合。
 *
 * 先按锚点排序并把相邻间距累加到统一坐标系，再用 PAVA 做单调回归，
 * 最后夹到可行区间；边界夹紧不会让多个标签塌缩到同一点。
 *
 * @param boxes 全部带底色标签
 * @param min 轴可用范围起点
 * @param max 轴可用范围终点
 * @returns 输入顺序 → 中心坐标；容量不足被隐藏的标签无条目
 */
function solveCenters(
  boxes: readonly CollisionBox[],
  min: number,
  max: number,
): ReadonlyMap<number, number> {
  const centers = new Map<number, number>()
  const kept = fitBoxes(boxes, min, max)
  if (kept.length === 0) return centers
  const sorted = [...kept].sort((a, b) => a.anchor - b.anchor || a.order - b.order)
  const count = sorted.length
  const offsets = new Array<number>(count)
  let gap = 0
  for (let index = 0; index < count; index++) {
    if (index > 0) gap += (sorted[index - 1]!.size + sorted[index]!.size) / 2
    offsets[index] = gap
  }
  const lower = min + sorted[0]!.size / 2
  const upper = max - sorted[count - 1]!.size / 2 - offsets[count - 1]!
  // 目标值统一到「去掉累计间距」的空间，约束变为 z 单调不减。
  const blocks: Array<{ start: number; end: number; sum: number; count: number }> = []
  for (let index = 0; index < count; index++) {
    blocks.push({
      start: index,
      end: index,
      sum: sorted[index]!.anchor - offsets[index]!,
      count: 1,
    })
    while (blocks.length >= 2) {
      const last = blocks[blocks.length - 1]!
      const previous = blocks[blocks.length - 2]!
      if (previous.sum / previous.count <= last.sum / last.count) break
      blocks.pop()
      previous.end = last.end
      previous.sum += last.sum
      previous.count += last.count
    }
  }
  for (const block of blocks) {
    const fitted = Math.min(Math.max(block.sum / block.count, lower), upper)
    for (let index = block.start; index <= block.end; index++) {
      centers.set(sorted[index]!.order, fitted + offsets[index]!)
    }
  }
  return centers
}

/** 附注行（note）与主行同色，只降低不透明度。 */
function lineOpacity(label: { readonly note?: string }, index: number): number {
  return label.note !== undefined && index === 1 ? 0.7 : 1
}

/**
 * 布局一条值轴列。
 *
 * @param labels 该列的全部值标签
 * @param column 列几何与投影
 * @returns 按绘制顺序排列的标签：纯文字刻度在前，底色块在后
 */
export function layoutValueAxisLabels(
  labels: readonly ValueAxisLabel[],
  column: ValueAxisColumn,
): readonly PlacedAxisLabel[] {
  const drafts: ValueDraft[] = []
  const boxes: CollisionBox[] = []
  labels.forEach((label, order) => {
    const anchor = column.projection.yFor(label.value)
    if (!Number.isFinite(anchor) || anchor < column.contentTop || anchor > column.contentBottom)
      return
    const lines = resolveValueLabelLines(label, column.projection)
    if (label.background === undefined) {
      drafts.push({ boxed: false, order, label, lines, anchor })
      return
    }
    const size = axisTagHeight(lines.length)
    drafts.push({ boxed: true, order, label, lines, anchor, size, color: label.background })
    boxes.push({ order, anchor, size })
  })

  const centers = solveCenters(boxes, column.contentTop, column.contentBottom)
  const texts = drafts
    .filter((draft): draft is ValueTextDraft => !draft.boxed)
    .sort((a, b) => a.anchor - b.anchor || a.order - b.order)
  const placedBoxes = drafts
    .filter((draft): draft is ValueBoxDraft => draft.boxed)
    .flatMap((draft) => {
      const center = centers.get(draft.order)
      return center === undefined ? [] : [{ draft, center }]
    })
    .sort((a, b) => a.center - b.center || a.draft.order - b.draft.order)

  const textX = column.offsetX + column.width / 2
  const placed: PlacedAxisLabel[] = texts.map((draft) => ({
    box: null,
    text: draft.lines.map(
      (text, index): PlacedAxisText => ({
        text,
        x: textX,
        y: draft.anchor + axisLineOffset(index, draft.lines.length),
        bold: false,
        opacity: lineOpacity(draft.label, index),
        color: column.palette.text,
      }),
    ),
  }))
  for (const { draft, center } of placedBoxes) {
    placed.push({
      box: {
        x: column.offsetX,
        y: center - draft.size / 2,
        width: column.width,
        height: draft.size,
        color: draft.color,
      },
      text: draft.lines.map(
        (text, index): PlacedAxisText => ({
          text,
          x: textX,
          y: center + axisLineOffset(index, draft.lines.length),
          bold: false,
          opacity: lineOpacity(draft.label, index),
          color: column.palette.onBackground,
        }),
      ),
    })
  }
  return placed
}

/** 时间轴底色块宽度：文本宽度加两侧内边距，最多占满列宽。 */
function timeTagWidth(text: string, columnWidth: number): number {
  return Math.min(
    columnWidth,
    measureAxisText(text, AXIS_LABEL_FONT_SIZE) + AXIS_TIME_TAG_PADDING * 2,
  )
}

/**
 * 布局一条时间轴行。
 *
 * @param labels 整帧时间标签
 * @param column 时间轴列几何与投影
 * @returns 按绘制顺序排列的标签：纯文字刻度在前，底色块在后
 */
export function layoutTimeAxisLabels(
  labels: readonly TimeAxisLabel[],
  column: TimeAxisColumn,
): readonly PlacedAxisLabel[] {
  const drafts: TimeDraft[] = []
  const boxes: CollisionBox[] = []
  labels.forEach((label, order) => {
    const anchor = column.projection.xFor(label.index)
    if (!Number.isFinite(anchor) || anchor < 0 || anchor > column.width) return
    if (label.background === undefined) {
      if (anchor < TIME_AXIS_EDGE_PADDING || anchor > column.width - TIME_AXIS_EDGE_PADDING) return
      drafts.push({ boxed: false, order, label, anchor })
      return
    }
    const width = timeTagWidth(label.text, column.width)
    drafts.push({ boxed: true, order, label, anchor, width, color: label.background })
    boxes.push({ order, anchor, size: width })
  })

  const centers = solveCenters(boxes, 0, column.width)
  const texts = drafts
    .filter((draft): draft is TimeTextDraft => !draft.boxed)
    .sort((a, b) => a.anchor - b.anchor || a.order - b.order)
  const placedBoxes = drafts
    .filter((draft): draft is TimeBoxDraft => draft.boxed)
    .flatMap((draft) => {
      const center = centers.get(draft.order)
      return center === undefined ? [] : [{ draft, center }]
    })
    .sort((a, b) => a.center - b.center || a.draft.order - b.draft.order)

  const placed: PlacedAxisLabel[] = texts.map((draft) => ({
    box: null,
    text: [
      {
        text: draft.label.text,
        x: draft.anchor,
        y: column.height / 2,
        bold: draft.label.bold === true,
        opacity: 1,
        color: column.palette.text,
      },
    ],
  }))
  for (const { draft, center } of placedBoxes) {
    placed.push({
      box: {
        x: center - draft.width / 2,
        y: 0,
        width: draft.width,
        height: column.height,
        color: draft.color,
      },
      text: [
        {
          text: draft.label.text,
          x: center,
          y: column.height / 2,
          bold: draft.label.bold === true,
          opacity: 1,
          color: column.palette.onBackground,
        },
      ],
    })
  }
  return placed
}
