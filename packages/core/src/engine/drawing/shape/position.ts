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
import { DRAWING_DIRECTION_COLORS } from '@/foundation/tokens/index.js'
import type {
  DrawingKind,
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  BaseDrawingType,
  invalidDrawingParams,
  isPointAnchor,
  parseBooleanParam,
  pointSlot,
  projectPoint,
} from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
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
  showPrices: boolean
  showLabels: boolean
}

/** 解析有限数字参数；越界直接报错。 */
function parseNumber(
  kind: DrawingKind,
  raw: Readonly<Record<string, unknown>>,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = raw[key]
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    invalidDrawingParams(kind, `${key} must be a finite number between ${min} and ${max}.`)
  }
  return value
}

const POSITION_PARAMS: TypedParamsCodec<PositionParams> = {
  defaults: () => ({
    accountBalance: 10_000,
    riskPercent: 1,
    showPrices: true,
    showLabels: true,
  }),
  parse: (raw) => ({
    accountBalance: parseNumber('position', raw, 'accountBalance', 10_000, 0, 1e15),
    riskPercent: parseNumber('position', raw, 'riskPercent', 1, 0, 100),
    showPrices: parseBooleanParam('position', raw, 'showPrices', true),
    showLabels: parseBooleanParam('position', raw, 'showLabels', true),
  }),
  fields: () => [
    {
      path: 'params.accountBalance',
      label: '账户余额',
      kind: 'number',
      min: 0,
      step: 100,
      tab: DRAWING_SETTING_TAB.params,
      group: '仓位',
    },
    {
      path: 'params.riskPercent',
      label: '风险百分比',
      kind: 'number',
      min: 0,
      max: 100,
      step: 0.1,
      tab: DRAWING_SETTING_TAB.params,
      group: '仓位',
    },
    {
      path: 'params.showPrices',
      label: '显示价格',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.params,
      group: '读数',
    },
    {
      path: 'params.showLabels',
      label: '显示读数',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.params,
      group: '读数',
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

  protected override paramsCodec(): TypedParamsCodec<PositionParams> {
    return POSITION_PARAMS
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

    const params = POSITION_PARAMS.parse(drawing.params)
    const entryY = entryPoint.y
    const targetY = targetPoint.y
    const left = Math.min(entryPoint.x, targetPoint.x)
    const right = Math.max(entryPoint.x, targetPoint.x)
    const centerX = (left + right) / 2
    const long = targetAnchor.price >= entryAnchor.price
    const directionColor = long ? DRAWING_DIRECTION_COLORS.up : DRAWING_DIRECTION_COLORS.down
    const profitColor = DRAWING_DIRECTION_COLORS.up
    const riskColor = DRAWING_DIRECTION_COLORS.down

    const areas: ShapeArea[] = []
    if (stopY !== entryY) {
      areas.push({
        points: [
          { x: left, y: entryY },
          { x: right, y: entryY },
          { x: right, y: stopY },
          { x: left, y: stopY },
        ],
        role: 'fill',
        style: { fill: riskColor, fillOpacity: 0.13 },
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
        role: 'fill',
        style: { fill: profitColor, fillOpacity: 0.13 },
      })
    }

    const segments: ShapeSegment[] = [
      { a: { x: left, y: entryY }, b: { x: right, y: entryY } },
      { a: { x: left, y: stopY }, b: { x: right, y: stopY }, style: { stroke: riskColor } },
      { a: { x: left, y: targetY }, b: { x: right, y: targetY }, style: { stroke: profitColor } },
    ]

    const texts: ShapeText[] = []
    if (params.showLabels) {
      const risk = Math.abs(entryAnchor.price - stopAnchor.price)
      const reward = Math.abs(targetAnchor.price - entryAnchor.price)
      const rr = risk > 0 ? reward / risk : 0
      const priceBase = Math.abs(entryAnchor.price)
      const rewardPercent = priceBase > 0 ? (reward / priceBase) * 100 : 0
      const riskPercent = priceBase > 0 ? (risk / priceBase) * 100 : 0
      const topY = Math.min(entryY, stopY, targetY)
      const targetText = `Target ${formatSignedText(rewardPercent)}%${params.showPrices ? ` @ ${formatPriceText(targetAnchor.price)}` : ''}`
      const stopText = `Stop ${formatSignedText(-riskPercent)}%${params.showPrices ? ` @ ${formatPriceText(stopAnchor.price)}` : ''}`
      const loss = (params.accountBalance * params.riskPercent) / 100
      const size = risk > 0 ? loss / risk : 0
      texts.push(
        {
          value: `${long ? 'LONG' : 'SHORT'} · R:R ${rr.toFixed(2)}`,
          point: { x: centerX, y: topY - 20 },
          align: 'center',
          baseline: 'bottom',
          style: { textColor: directionColor },
        },
        {
          value: `亏损 ${formatPriceText(loss)} · 数量 ${formatQuantityText(size)}`,
          point: { x: centerX, y: topY - 4 },
          align: 'center',
          baseline: 'bottom',
        },
        {
          value: targetText,
          point: { x: centerX, y: (entryY + targetY) / 2 },
          align: 'center',
          baseline: 'middle',
          style: { textColor: profitColor },
        },
        {
          value: stopText,
          point: { x: centerX, y: (entryY + stopY) / 2 },
          align: 'center',
          baseline: 'middle',
          style: { textColor: riskColor },
        },
      )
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
