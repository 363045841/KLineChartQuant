/** 统一轴 API：配置从 Kernel 事实读取，运行时 Pane 只负责几何与价格映射。 */
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import {
  isPriceAxisRangeMode,
  PRICE_AXIS_RANGE_MODE,
} from '@/foundation/config/priceAxisRangeMode.js'
import { ScaleType } from '@/foundation/types/scaleType.js'
import type {
  AxisBase,
  AxisConfig,
  AxisScaleConfig,
  ObjectAxesApi,
  ObjectAxesDependencies,
  PaneAxisDeclaration,
} from '../axisTypes.js'

interface AxisRangeMove {
  readonly axisId: string
  readonly range: import('../../scale/index.js').PriceRange
}

/** API 不缓存业务绑定；每次从对象状态的统一投影读取。 */
export function createObjectAxesApi(deps: ObjectAxesDependencies): ObjectAxesApi {
  const findSpec = (axisId: string): PaneAxisDeclaration | undefined =>
    deps.listAxes().find((axis) => axis.axisId === axisId)

  const requireSpec = (axisId: string): PaneAxisDeclaration => {
    const spec = findSpec(axisId)
    if (!spec) throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `轴未注册：${axisId}`)
    return spec
  }

  const requireConfig = (axisId: string): AxisConfig => {
    const config = deps.ranges.readonly.configs.peek()[axisId]
    if (!config)
      throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `轴 ${axisId} 缺少完整配置`)
    return config
  }

  /** 命令可以在轴声明刚出现时创建配置；这是写入边界，不是读取默认值。 */
  const ensureConfig = (axisId: string): AxisConfig => {
    requireSpec(axisId)
    return deps.ranges.actions.createAxis(axisId)
  }

  const requireAxis = (axisId: string) => {
    const paneId = deps.getAxisPaneId(axisId)
    if (paneId === undefined)
      throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `轴未注册：${axisId}`)
    const pane = deps.getPane(paneId)
    if (!pane)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        `轴 ${axisId} 所属 Pane ${paneId} 不存在`,
      )
    return pane.axis(axisId)
  }

  const requireManualRange = (axisId: string): import('../../scale/index.js').PriceRange => {
    const config = requireConfig(axisId)
    if (config.range.mode !== PRICE_AXIS_RANGE_MODE.Manual || config.range.range === null)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        `轴 ${axisId} 没有已初始化的手动范围`,
      )
    return config.range.range
  }

  const commitRanges = (moves: ReadonlyArray<AxisRangeMove>): void => {
    if (moves.length === 0) return
    deps.ranges.actions.setManualRanges(moves)
    deps.project()
  }

  /** 百分比基准：手动取配置，自动取当前运行时基准；其他刻度没有基准。 */
  const currentBaseValue = (axisId: string, config: AxisConfig): number | null => {
    if (config.scale.type !== ScaleType.Percent) return null
    return config.scale.base.mode === 'manual'
      ? config.scale.base.value
      : requireAxis(axisId).getBasePrice()
  }

  /** 选择百分比时，复用已有基准配置或为价格轴启用自动基准。 */
  const selectablePercentBase = (
    spec: PaneAxisDeclaration,
    scale: AxisScaleConfig,
  ): AxisBase | undefined => {
    if (scale.type === ScaleType.Percent) return scale.base
    return spec.isPriceSeries ? { mode: 'auto' } : undefined
  }

  return {
    list: () =>
      deps.listAxes().flatMap((axis) =>
        axis.objectIds.map((objectId) => ({
          objectId,
          paneId: axis.paneId,
          axisId: axis.axisId,
        })),
      ),
    bindingFor(objectId) {
      const binding = this.list().find((item) => item.objectId === objectId)
      if (!binding)
        throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `对象未绑定轴：${objectId}`)
      return binding
    },
    get: requireAxis,
    configuration(axisId) {
      const config = requireConfig(axisId)
      return {
        config,
        availableRangeModes: deps.availableRangeModes(axisId),
        canSelectPercent: selectablePercentBase(requireSpec(axisId), config.scale) !== undefined,
        baseValue: currentBaseValue(axisId, config),
      }
    },
    setScaleType(axisId, type, baseValue) {
      const spec = requireSpec(axisId)
      const config = ensureConfig(axisId)
      if (!Object.values(ScaleType).includes(type))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `非法轴变换类型：${type}`)
      let scale: AxisScaleConfig
      if (type === ScaleType.Percent) {
        const base =
          baseValue !== undefined
            ? ({ mode: 'manual', value: baseValue } as const)
            : selectablePercentBase(spec, config.scale)
        if (base === undefined)
          throw new KLineChartError(
            GENERIC_ERROR_CODES.INVALID_PARAM,
            `轴 ${axisId} 的百分比变换必须提供非零基准值`,
          )
        scale = { type: ScaleType.Percent, base }
      } else {
        scale = { type }
      }
      deps.ranges.actions.setScale(axisId, scale)
      deps.project()
    },
    setRangeMode(axisId, mode) {
      requireSpec(axisId)
      ensureConfig(axisId)
      if (!isPriceAxisRangeMode(mode))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `非法轴范围模式：${mode}`)
      if (!deps.availableRangeModes(axisId).includes(mode))
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_PARAM,
          `轴 ${axisId} 在当前视图下不支持范围模式：${mode}`,
        )
      if (mode === PRICE_AXIS_RANGE_MODE.Manual)
        deps.ranges.actions.setRange(axisId, {
          mode,
          range: requireAxis(axisId).getDisplayRange(),
        })
      else deps.ranges.actions.setRange(axisId, { mode })
      deps.project()
    },
    setSide(axisId, side) {
      requireSpec(axisId)
      ensureConfig(axisId)
      deps.ranges.actions.setSide(axisId, side)
      deps.project()
    },
    resetAxis(axisId) {
      requireSpec(axisId)
      deps.ranges.actions.resetAxis(axisId)
      deps.project()
    },
    translate(axisId, deltaY) {
      if (!Number.isFinite(deltaY))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴平移量必须为有限数值')
      const axis = requireAxis(axisId)
      deps.ranges.actions.setManualRange(
        axisId,
        axis.translateRange(requireManualRange(axisId), deltaY),
      )
      deps.project()
    },
    scale(axisId, deltaY, anchorY) {
      if (!Number.isFinite(deltaY) || (anchorY !== undefined && !Number.isFinite(anchorY)))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴缩放量和锚点必须为有限数值')
      const axis = requireAxis(axisId)
      deps.ranges.actions.setManualRange(
        axisId,
        axis.scaleRange(requireManualRange(axisId), deltaY, anchorY),
      )
      deps.project()
    },
    panPane(paneId, deltaY) {
      if (!Number.isFinite(deltaY))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴平移量必须为有限数值')
      if (deltaY === 0) return false
      const pane = deps.getPane(paneId)
      if (!pane)
        throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `Pane 未注册：${paneId}`)
      const moves: AxisRangeMove[] = []
      for (const { axisId } of pane.axes) {
        const config = requireConfig(axisId)
        if (config.range.mode !== PRICE_AXIS_RANGE_MODE.Manual || config.range.range === null)
          continue
        moves.push({
          axisId,
          range: pane.axis(axisId).translateRange(config.range.range, deltaY),
        })
      }
      commitRanges(moves)
      return moves.length > 0
    },
    zoomAxis(axisId, deltaY, anchorY) {
      if (!Number.isFinite(deltaY) || (anchorY !== undefined && !Number.isFinite(anchorY)))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴缩放量和锚点必须为有限数值')
      if (deltaY === 0) return
      const axis = requireAxis(axisId)
      const config = requireConfig(axisId)
      if (config.range.mode !== PRICE_AXIS_RANGE_MODE.Manual || config.range.range === null) {
        deps.ranges.actions.setRange(axisId, {
          mode: PRICE_AXIS_RANGE_MODE.Manual,
          range: axis.scaleRange(axis.getDisplayRange(), deltaY, anchorY),
        })
      } else {
        deps.ranges.actions.setManualRange(
          axisId,
          axis.scaleRange(config.range.range, deltaY, anchorY),
        )
      }
      deps.project()
    },
    hitTest(paneId, x, side) {
      if (!Number.isFinite(x))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '轴命中坐标必须为有限数值')
      if (!deps.getPane(paneId))
        throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `Pane 未注册：${paneId}`)
      const layout = deps.getLayout(paneId)
      return (
        Object.entries(layout).find(
          ([, column]) =>
            column.side === side && x >= column.left && x < column.left + column.width,
        )?.[0] ?? null
      )
    },
  }
}
