/**
 * 多空计划：用户只点 entry 与 target，stop 由 1:2 风险收益比派生。
 *
 * 第二次点击同时决定方向与目标：target 在 entry 上方为做多、下方为做空；
 * stop 固定在 entry 另一侧、距离为 target 距离的一半，并与 target 共用同一条竖边
 * （由槽位的 `sharedWith` 声明，拖任意一方都改同一条边）。
 * 派生只依赖价格，文档与 Agent 创建不需要视口。
 */

import {
  formatPriceText,
  formatQuantityText,
  formatSignedText,
} from '@/foundation/format/quoteText.js'
import { DRAWING_DIRECTION_COLORS, withAlpha } from '@/foundation/tokens/index.js'
import type {
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  invalidDrawingParams,
  isPointAnchor,
  pointSlot,
  projectPoint,
} from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import { defineParams } from './params.js'
import type {
  AnchorSlot,
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 多空计划参数。 */
type PositionParams = {
  accountBalance: number
  riskPercent: number
  showText: boolean
  showHeader: boolean
  showLossSize: boolean
  showTargetLabel: boolean
  showStopLabel: boolean
  showPrices: boolean
  profitColor: string
  lossColor: string
}

const positionParams = defineParams('position', {
  accountBalance: { label: '账户余额', kind: 'number', defaultValue: 10_000, min: 0, max: 1e15, step: 100, group: '仓位' },
  riskPercent: { label: '风险百分比', kind: 'number', defaultValue: 1, min: 0, max: 100, step: 0.1, group: '仓位' },
  showText: { label: '显示文字', kind: 'boolean', defaultValue: true, group: '读数', tab: DRAWING_SETTING_TAB.text },
  showHeader: { label: '显示方向及盈亏比', kind: 'boolean', defaultValue: true, group: '读数', tab: DRAWING_SETTING_TAB.text },
  showLossSize: { label: '显示亏损及数量', kind: 'boolean', defaultValue: true, group: '读数', tab: DRAWING_SETTING_TAB.text },
  showTargetLabel: { label: '显示目标', kind: 'boolean', defaultValue: true, group: '读数', tab: DRAWING_SETTING_TAB.text },
  showStopLabel: { label: '显示止损', kind: 'boolean', defaultValue: true, group: '读数', tab: DRAWING_SETTING_TAB.text },
  showPrices: { label: '显示档位价格', kind: 'boolean', defaultValue: false, group: '读数', tab: DRAWING_SETTING_TAB.text },
  profitColor: { label: '盈利区颜色', kind: 'color', defaultValue: DRAWING_DIRECTION_COLORS.up, group: '配色' },
  lossColor: { label: '亏损区颜色', kind: 'color', defaultValue: DRAWING_DIRECTION_COLORS.down, group: '配色' },
})
const POSITION_PARAMS: TypedParamsCodec<PositionParams> = {
  ...positionParams,
  fields: () => [
    ...positionParams.fields(),
    {
      path: 'anchors',
      label: '价位',
      kind: 'positionLevels',
      tab: DRAWING_SETTING_TAB.params,
      group: '价位',
      persistable: false,
      batchable: false,
    },
  ],
}

/**
 * 三个持久锚点必须都是点锚点；保留调用方的锚点类型（持久或已解析）。
 *
 * @param anchors 按 entry / stop / target 排列的锚点
 * @returns 三个点锚点；任一不是点锚点时返回 null
 */
function positionAnchors<TAnchor extends PersistedDrawingAnchor>(
  anchors: readonly TAnchor[],
):
  | [TAnchor & PointDrawingAnchor, TAnchor & PointDrawingAnchor, TAnchor & PointDrawingAnchor]
  | null {
  const [entry, stop, target] = anchors
  if (
    !entry ||
    !stop ||
    !target ||
    !isPointAnchor(entry) ||
    !isPointAnchor(stop) ||
    !isPointAnchor(target)
  )
    return null
  return [entry, stop, target]
}

/**
 * 按 1:2 风险收益比派生止损价：风险距离取目标距离的一半，放在 entry 另一侧。
 *
 * @param entry 入场锚点
 * @param target 目标锚点
 * @returns 止损价格
 */
function deriveStopPrice(entry: PointDrawingAnchor, target: PointDrawingAnchor): number {
  return entry.price - (target.price - entry.price) / 2
}

/** 把价格按入场价镜像，保留它到 entry 的距离。 */
function mirrorPrice(price: number, axis: number): number {
  return 2 * axis - price
}

/**
 * 保持 stop 与 target 位于 entry 两侧，只镜像、不移动正在拖拽的那个锚点。
 *
 * - 拖 target：保留 target，把 stop 镜像到另一侧；
 * - 拖 stop 或 entry：保留 stop，把 target 镜像到另一侧。
 *
 * 任一侧贴住 entry 时不做处理，避免把水平价位翻到同一侧后失去方向。
 *
 * @param anchors 会被就地修改的锚点列表
 * @param movedIndex 正在拖拽的锚点下标
 */
function constrainPosition(anchors: PersistedDrawingAnchor[], movedIndex: number): void {
  const points = positionAnchors(anchors)
  if (!points) return
  const [entry, stop, target] = points
  const stopSide = Math.sign(stop.price - entry.price)
  const targetSide = Math.sign(target.price - entry.price)
  if (stopSide === 0 || targetSide === 0 || stopSide !== targetSide) return
  if (movedIndex === 2) {
    stop.price = mirrorPrice(stop.price, entry.price)
  } else {
    target.price = mirrorPrice(target.price, entry.price)
  }
}

/** 多空计划。 */
export class PositionType extends BaseDrawingType {
  readonly kind = 'position' as const
  readonly label = '多空计划'
  readonly group = 'measure'
  /** 入场/止损/目标由专用控件写锚点，不暴露通用坐标页签。 */
  override readonly pointsEditable = false

  /** 盈亏区填充是背景；选中后可从填充拖动。 */
  override readonly fillHit = 'background-drag'

  protected override paramsCodec(): TypedParamsCodec<PositionParams> {
    return POSITION_PARAMS
  }

  /** 盈亏区颜色是语义参数；不再暴露会被几何覆盖的通用 fill。 */
  override styleSpec() {
    return defaultStyleSpec({ fill: false })
  }

  /** 两个输入锚点（entry / target）物化为 entry / stop / target 三个自由点锚点。 */
  override anchorSpec(): AnchorSpec {
    const entry: AnchorSlot = pointSlot('entry')
    // stop 与 target 共用同一条竖边：时间归 target 所有，拖拽时由锚点同步互相带动。
    const stop: AnchorSlot = {
      role: 'stop',
      free: 'both',
      storage: 'point',
      sharedWith: { time: 'target' },
    }
    const target: AnchorSlot = pointSlot('target')
    return {
      inputs: [entry, target],
      slots: [entry, stop, target],
      materialize: (anchors, createAnchorId) => {
        const [entryAnchor, targetAnchor] = anchors
        if (!entryAnchor || !targetAnchor) return [...anchors]
        if (!isPointAnchor(entryAnchor) || !isPointAnchor(targetAnchor)) {
          invalidDrawingParams('position', 'Entry and target must both be point anchors.')
        }
        return [
          { ...entryAnchor },
          {
            id: createAnchorId(),
            type: 'point',
            time: targetAnchor.time,
            price: deriveStopPrice(entryAnchor, targetAnchor),
          },
          { ...targetAnchor },
        ]
      },
    }
  }

  override constrainAnchorDrag(index: number, anchors: PersistedDrawingAnchor[]): void {
    constrainPosition(anchors, index)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = positionAnchors(drawing.anchors)
    if (!points) return null
    const [entryAnchor, stopAnchor, targetAnchor] = points
    const entryPoint = projectPoint(projection, entryAnchor)
    const targetPoint = projectPoint(projection, targetAnchor)
    if (!entryPoint || !targetPoint) return null
    // stop 的时间归 target 所有，几何只消费它的价格档位。
    const stopY = projection.yOf(stopAnchor.price)
    if (!Number.isFinite(stopY)) return null

    const params = drawing.params as PositionParams
    const entryY = entryPoint.y
    const targetY = targetPoint.y
    const left = Math.min(entryPoint.x, targetPoint.x)
    const right = Math.max(entryPoint.x, targetPoint.x)
    const centerX = (left + right) / 2
    const long = targetAnchor.price >= entryAnchor.price
    const profitColor = params.profitColor
    const riskColor = params.lossColor

    const areas: ShapeArea[] = []
    if (stopY !== entryY) {
      areas.push({
        points: [
          { x: left, y: entryY },
          { x: right, y: entryY },
          { x: right, y: stopY },
          { x: left, y: stopY },
        ],
        style: { fill: withAlpha(riskColor, 0.13) },
      })
    }
    if (targetY !== entryY) {
      areas.push({
        points: [
          { x: left, y: entryY },
          { x: right, y: entryY },
          { x: right, y: targetY },
          { x: left, y: targetY },
        ],
        style: { fill: withAlpha(profitColor, 0.13) },
      })
    }

    const segments: ShapeSegment[] = [
      { a: { x: left, y: entryY }, b: { x: right, y: entryY } },
      { a: { x: left, y: stopY }, b: { x: right, y: stopY }, style: { stroke: riskColor } },
      { a: { x: left, y: targetY }, b: { x: right, y: targetY }, style: { stroke: profitColor } },
    ]

    const texts: ShapeText[] = []
    if (params.showText) {
      const risk = Math.abs(entryAnchor.price - stopAnchor.price)
      const reward = Math.abs(targetAnchor.price - entryAnchor.price)
      const rr = risk > 0 ? reward / risk : 0
      const priceBase = Math.abs(entryAnchor.price)
      const rewardPercent = priceBase > 0 ? (reward / priceBase) * 100 : 0
      const riskPercent = priceBase > 0 ? (risk / priceBase) * 100 : 0
      const topY = Math.min(entryY, stopY, targetY)
      const targetText = `Target ${formatSignedText(rewardPercent)}%${
        params.showPrices ? ` @ ${formatPriceText(targetAnchor.price, projection.priceDecimals)}` : ''
      }`
      const stopText = `Stop ${formatSignedText(-riskPercent)}%${
        params.showPrices ? ` @ ${formatPriceText(stopAnchor.price, projection.priceDecimals)}` : ''
      }`
      const loss = (params.accountBalance * params.riskPercent) / 100
      const size = risk > 0 ? loss / risk : 0
      if (params.showHeader) {
        texts.push({
          value: `${long ? 'LONG' : 'SHORT'} · R:R ${rr.toFixed(2)}`,
          point: { x: centerX, y: topY - 20 },
          align: 'center',
          baseline: 'bottom',
        })
      }
      if (params.showLossSize) {
        texts.push({
          value: `亏损 ${formatPriceText(loss, projection.priceDecimals)} · 数量 ${formatQuantityText(size)}`,
          point: { x: centerX, y: topY - 4 },
          align: 'center',
          baseline: 'bottom',
        })
      }
      if (params.showTargetLabel) {
        texts.push({
          value: targetText,
          point: { x: centerX, y: (entryY + targetY) / 2 },
          align: 'center',
          baseline: 'middle',
        })
      }
      if (params.showStopLabel) {
        texts.push({
          value: stopText,
          point: { x: centerX, y: (entryY + stopY) / 2 },
          align: 'center',
          baseline: 'middle',
        })
      }
    }

    return {
      areas,
      segments,
      ...(texts.length === 0 ? {} : { texts }),
      priceRange: {
        min: Math.min(entryAnchor.price, stopAnchor.price, targetAnchor.price),
        max: Math.max(entryAnchor.price, stopAnchor.price, targetAnchor.price),
      },
    }
  }
}
