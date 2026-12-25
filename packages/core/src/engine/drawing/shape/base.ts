/** DrawingType 的公共缺省：锚点、参数、样式、范围与投影辅助，子类只覆盖差异。 */

import type {
  DrawingLabelTarget,
  DrawingLabelTargetSpec,
  DrawingText,
  LineExtend,
} from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { Point } from '@/foundation/geometry/index.js'
import type { SettingField, SettingsPreset, SettingsSchema } from '@/foundation/settings/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  applyAxisGates,
  extendField,
  labelsField,
  pointsField,
  styleSettings,
  textField,
  visibilityFields,
} from './settings.js'
import { defaultStyleSpec } from './style.js'
import type {
  AnchorSlot,
  AnchorSpec,
  DrawingFillHit,
  DrawingGroupId,
  DrawingProjection,
  DrawingType,
  ShapeGeometry,
  ShapeSegment,
  StyleSpec,
  TypedParamsCodec,
} from './types.js'

/** 两轴自由的点锚点槽位。 */
export function pointSlot(role: string, free: AnchorSlot['free'] = 'both'): AnchorSlot {
  return { role, free, storage: 'point' }
}

/** 点锚点槽位，并声明与同 spec 内其它 role 共享的坐标轴。 */
export function linkedPointSlot(
  role: string,
  sharedWith: NonNullable<AnchorSlot['sharedWith']>,
): AnchorSlot {
  return { ...pointSlot(role), sharedWith }
}

/** 点锚点物化：输入直接作为持久锚点。 */
function identityMaterialize(
  anchors: ReadonlyArray<PersistedDrawingAnchor>,
): PersistedDrawingAnchor[] {
  return anchors.map((anchor) => ({ ...anchor }))
}

/**
 * 构造点锚点契约。
 * @param inputCount 用户点击次数
 * @param persistedCount 持久锚点数，缺省与输入一致
 * @param materialize 输入到持久锚点的补齐规则
 */
export function pointAnchorSpec(
  inputCount: number,
  persistedCount = inputCount,
  materialize: AnchorSpec['materialize'] = identityMaterialize,
): AnchorSpec {
  const slots = (count: number): AnchorSlot[] =>
    Array.from({ length: count }, (_, index) => pointSlot(`p${index + 1}`))
  return { inputs: slots(inputCount), slots: slots(persistedCount), materialize }
}

/** 输入与持久锚点一致时的契约。 */
export function identityAnchorSpec(
  inputs: readonly AnchorSlot[],
  slots: readonly AnchorSlot[] = inputs,
): AnchorSpec {
  return { inputs, slots, materialize: identityMaterialize }
}

export { defaultStyleSpec }

/** 无参数形状的 codec：域内确实没有可配置参数。 */
const EMPTY_PARAMS_CODEC: TypedParamsCodec<Record<string, unknown>> = Object.freeze({
  defaults: () => ({}),
  parse: () => ({}),
  fields: (): readonly SettingField[] => [],
})

/** 非法参数统一按领域错误抛出；details 统一携带 kind 与出错字段 field。 */
export function invalidDrawingParams(kind: string, message: string, field?: string): never {
  throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, message, {
    details: { kind, ...(field === undefined ? {} : { field }) },
  })
}

/**
 * 参数字段值校验失败：同一份错误格式供 scalar/levels/text 等所有绘图参数边界使用。
 *
 * @param kind 图元种类
 * @param field 字段路径，例如 sigma / levels[0].ratio / text.align
 * @param expected 由字段声明派生的约束描述
 * @returns 永不返回，抛出带 kind / field 的领域错误
 */
export function invalidDrawingParamValue(kind: string, field: string, expected: string): never {
  return invalidDrawingParams(
    kind,
    `Parameter '${field}' for '${kind}' must be ${expected}.`,
    field,
  )
}

/**
 * 填充命中的唯一判定：把声明式策略与选中态合成 body / background。
 * 命中层的所有消费者都走这里，不再各自解释 `DrawingFillHit`。
 *
 * @param mode 图元类型声明的填充命中类别
 * @param selected 图元当前是否被选中
 * @returns 本次命中里填充扮演的面：本体或背景
 */
export function resolveFillHit(mode: DrawingFillHit, selected: boolean): 'body' | 'background' {
  return mode === 'background' || (mode === 'background-drag' && !selected) ? 'background' : 'body'
}

/** 所有内置形状的公共基类。 */
export abstract class BaseDrawingType implements DrawingType {
  abstract readonly kind: DrawingKind
  abstract readonly label: string
  abstract readonly group: DrawingGroupId

  readonly agentExposed: boolean = true
  readonly axisLabels: 'both' | 'price' | 'time' = 'both'
  readonly defaultExtend: LineExtend = 'none'
  /** 缺省逐点点击放置；需要一次拖拽成形的形状覆盖为 drag。 */
  readonly placement: 'click' | 'drag' = 'click'
  /** 缺省填充即本体；装饰性填充覆盖为 background / background-drag。 */
  readonly fillHit: DrawingFillHit = 'body'
  /** 延伸和文字内容都是形状能力的声明，设置字段只在 base 生成一次。 */
  readonly extendEditable: boolean = false
  readonly textIsContent: boolean = false
  readonly pointsEditable: boolean = true
  readonly clampAnchorToDataEnd: boolean = false
  readonly clampBodyToDataEnd: boolean = false

  /** 参数 codec；有参数的形状覆盖它，几何与文档都走同一份解析。 */
  protected paramsCodec(): TypedParamsCodec<Record<string, unknown>> {
    return EMPTY_PARAMS_CODEC
  }

  /** 文档层消费的非泛型入口。 */
  get params(): TypedParamsCodec<Record<string, unknown>> {
    return this.paramsCodec()
  }

  /** 缺省锚点：两个两轴自由点。 */
  anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  /** 缺省样式：单描边、用户可改线条色。 */
  styleSpec(): StyleSpec {
    return defaultStyleSpec()
  }

  /** 一键预设；形状按需覆盖，UI 只渲染声明。 */
  presets(): readonly SettingsPreset[] {
    return []
  }

  /** 附加的样式字段；需要与线宽/线型同组时由形状覆盖。 */
  protected extraStyleFields(): readonly SettingField[] {
    return []
  }

  /** 全部可编辑设置：参数 + 样式 + 结构字段，只在 base 拼装一次。 */
  settings(): SettingsSchema {
    const spec = this.styleSpec()
    const defaults = this.params.defaults()
    const hasLabels = this.labelTargetSpecs(defaults).length > 0
    const presets = this.presets()
    return {
      // 页签顺序由字段声明顺序推导：工具自身的参数优先，设置弹窗默认落在参数页。
      fields: [
        ...this.params.fields(),
        ...(this.extendEditable ? [extendField()] : []),
        ...styleSettings(spec),
        ...this.extraStyleFields(),
        ...(this.textIsContent ? [textField()] : []),
        ...(hasLabels
          ? [
              labelsField(),
              {
                path: 'labels.position',
                label: '标签位置',
                kind: 'select' as const,
                options: [
                  { value: 'start', label: '起点' },
                  { value: 'center', label: '中间' },
                  { value: 'end', label: '终点' },
                ],
                templateOnly: true,
                tab: labelsField().tab,
              },
            ]
          : []),
        ...(this.pointsEditable ? [pointsField()] : []),
        ...visibilityFields(),
      ],
      ...(presets.length > 0 ? { presets } : {}),
    }
  }

  protected readonly staticLabels: readonly DrawingLabelTarget[] = []

  /** 标签目标 spec：形状可覆盖以声明名称、位置与上下侧。 */
  labelTargetSpecs(_params: Readonly<Record<string, unknown>>): readonly DrawingLabelTargetSpec[] {
    return this.staticLabels.map((id) => ({
      id,
      name: id,
      ...(id !== 'inside' ? { positions: ['start', 'center', 'end'] as const, side: true } : {}),
      default: id === 'inside',
    }))
  }

  defaultText(): DrawingText | undefined {
    return undefined
  }

  /** 水平可见范围按锚点包围盒；延长语义由实例或缺省声明决定。 */
  extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    return anchorExtent(drawing.anchors, drawing.extend ?? this.defaultExtend)
  }

  abstract geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null

  /** 可选：拖拽跟随规则。 */
  dragFollowers?(index: number): readonly MovingAnchor[]

  /** 可选：跨锚点约束。 */
  constrain?(anchors: PersistedDrawingAnchor[]): void

  /** 可选：按被拖拽把手施加跨锚点约束。 */
  constrainAnchorDrag?(index: number, anchors: PersistedDrawingAnchor[]): void
}

/** 是否为点锚点；历史数据可省略 type，缺省即点锚点。 */
export function isPointAnchor(anchor: PersistedDrawingAnchor): anchor is PointDrawingAnchor {
  return anchor.type !== 'horizontal' && anchor.type !== 'vertical'
}

/** 已解析的点锚点：持久字段 + 当前帧索引。 */
type ResolvedPointAnchor = ResolvedDrawingAnchor & PointDrawingAnchor

/** 已解析锚点是否为点锚点。 */
function isResolvedPointAnchor(anchor: ResolvedDrawingAnchor): anchor is ResolvedPointAnchor {
  return isPointAnchor(anchor)
}

/**
 * 取前 `count` 个点锚点；数量不符或含非点锚点时返回 null。
 *
 * @param drawing 已解析图元
 * @param count 需要的点锚点数量
 * @returns 已解析的点锚点数组或 null
 */
export function pointAnchors(
  drawing: ResolvedDrawingObject,
  count: number,
): ResolvedPointAnchor[] | null {
  const slots = drawing.anchors.slice(0, count)
  if (slots.length !== count) return null
  const points: ResolvedPointAnchor[] = []
  for (const anchor of slots) {
    if (!isResolvedPointAnchor(anchor)) return null
    points.push(anchor)
  }
  return points
}

/**
 * 持久锚点的时间戳。
 *
 * 点/垂直锚点的时间可能是字符串（导入数据），物化与跨锚点约束统一转成数字。
 *
 * @param anchor 持久锚点
 * @returns 时间戳数字；缺失时间时为 NaN
 */
export function anchorTimestamp(anchor: PersistedDrawingAnchor): number {
  return Number(anchor.time)
}

/** 投影一个普通点锚点；单轴锚点不参与点几何。 */
export function projectPoint(
  projection: DrawingProjection,
  anchor: ResolvedDrawingAnchor,
): Point | null {
  if (!isPointAnchor(anchor)) return null
  const x = projection.xOf(anchor.index)
  const y = projection.yOf(anchor.price)
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/** 投影全部锚点；任一锚点不可投影时返回 null。 */
export function projectPoints(
  projection: DrawingProjection,
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
): Point[] | null {
  const points: Point[] = []
  for (const anchor of anchors) {
    const point = projectPoint(projection, anchor)
    if (!point) return null
    points.push(point)
  }
  return points
}

/**
 * 输入未齐时的预览几何：把已落锚点按顺序连成折线。
 *
 * 只由几何入口在锚点数少于持久槽位时调用；形状的 `geometry` 只负责完整图形。
 *
 * @param anchors 已解析锚点
 * @param projection 单轴投影
 * @returns 折线几何；少于两个可投影点时返回 null
 */
function polylineGeometry(
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  projection: DrawingProjection,
): ShapeGeometry | null {
  const points = projectPoints(projection, anchors)
  if (!points || points.length < 2) return null
  const segments: ShapeSegment[] = []
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    if (a && b) segments.push({ a, b })
  }
  return segments.length === 0 ? null : { segments }
}

/** 形状的持久锚点槽位数；按形状实例缓存。 */
const PERSISTED_SLOT_COUNTS = new WeakMap<DrawingType, number>()

/** 取形状的持久锚点槽位数；形状实例首次使用时计算并缓存。 */
function persistedSlotCount(type: DrawingType): number {
  const cached = PERSISTED_SLOT_COUNTS.get(type)
  if (cached !== undefined) return cached
  const count = type.anchorSpec().slots.length
  PERSISTED_SLOT_COUNTS.set(type, count)
  return count
}

/**
 * 形状几何的唯一入口：锚点未齐时统一画已落锚点折线，完整时交给形状的 `geometry`。
 *
 * 帧投影、命中与价格范围都必须经过这里，避免各自的“部分几何”实现漂移。
 *
 * @param type 形状定义
 * @param drawing 已解析图元
 * @param projection 当前帧投影
 * @returns 屏幕几何；不足两个可投影点时为 null
 */
export function resolveShapeGeometry(
  type: DrawingType,
  drawing: ResolvedDrawingObject,
  projection: DrawingProjection,
): ShapeGeometry | null {
  if (drawing.anchors.length < persistedSlotCount(type)) {
    return polylineGeometry(drawing.anchors, projection)
  }
  const parsed = type.params.parse(drawing.params)
  return type.geometry(
    {
      ...drawing,
      params: applyAxisGates(parsed, type.params.fields(), { logScale: projection.isLogAxis }),
      extend: drawing.extend ?? (type.defaultExtend === 'none' ? undefined : type.defaultExtend),
    },
    projection,
  )
}

/** 两个屏幕点是否重合。 */
export function isDegenerate(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

/** 由两个屏幕点生成线段；重合时不产生线段。 */
export function segment(
  a: Point,
  b: Point,
  labelTarget?: DrawingLabelTarget,
  extend?: ShapeSegment['extend'],
): ShapeSegment | null {
  if (isDegenerate(a, b)) return null
  return {
    a,
    b,
    ...(labelTarget === undefined ? {} : { labelTarget }),
    ...(extend === undefined ? {} : { extend }),
  }
}

/** 过滤掉空线段。 */
export function compactSegments(items: ReadonlyArray<ShapeSegment | null>): ShapeSegment[] {
  return items.filter((item): item is ShapeSegment => item !== null)
}
