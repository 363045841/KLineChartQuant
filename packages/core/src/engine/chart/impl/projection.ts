/**
 * 图表运行时投影的捕获：把已提交状态整理成一次可比较的快照。
 *
 * 纯读取，不写状态；轴配置只从状态读取，不在读取路径上计算默认值或做视图特判。
 */

import { symbolSpecIdentityKey } from '@/engine/data/symbolIdentity.js'
import type { DrawingObject } from '@/engine/drawing/index.js'
import { filterDrawingsInScope } from '@/engine/drawing/model/impl/drawingScope.js'
import {
  AXIS_GROUP_DRAWING,
  AXIS_GROUP_PRICE,
  axisGroupId,
  indicatorAxisGroupKey,
} from '@/engine/pane/axisGroups.js'
import { resolvePaneAxes, type StandaloneAxisDeclaration } from '@/engine/pane/axisResolver.js'
import type { ObjectAxisSpec, PaneAxisDeclaration, PaneAxisSpec } from '@/engine/pane/axisTypes.js'
import type { PaneSpec } from '@/engine/pane/types.js'
import { formatPlotValue } from '@/engine/plots/impl/plotValueFormat.js'
import { CANDLE_LAYER_ID } from '@/engine/renderers/rendererIds.js'
import { priceDecimals } from '@/foundation/format/quoteText.js'
import type { RuntimeProjectionSnapshot } from '@/engine/runtimeProjection/types.js'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import { resolveChartWorkspaceId } from '../../../foundation/types/chartView.js'
import type { DrawingInteractionController } from '../../drawing/index.js'
import type { ChartIndicatorManager } from '../../indicators/chartIndicatorManager.js'
import type { DefinitionRegistry } from '../../indicators/registry/index.js'
import { CANDLE_RENDERER_NAME } from '../../renderers/rendererIds.js'
import type { ChartStateKernel } from '../../state/chartStateKernel.js'

/** 投影捕获所需的只读依赖。 */
export interface ChartProjectionDeps {
  readonly kernel: ChartStateKernel
  readonly definitions: DefinitionRegistry
  readonly indicatorManager: ChartIndicatorManager
  readonly getDrawingSession: () => DrawingInteractionController | null
}

/** 一次轴声明收集结果；同步配置与捕获投影共用同一份。 */
export interface ChartAxisDeclarations {
  readonly workspaceId: ChartWorkspaceId
  readonly panes: readonly PaneSpec[]
  readonly objects: readonly ObjectAxisSpec[]
  readonly standalone: readonly StandaloneAxisDeclaration[]
  readonly axes: ReadonlyMap<string, ReadonlyArray<PaneAxisDeclaration>>
}

/**
 * 收集当前工作区的轴声明。
 *
 * 轴的集合只由窗格里的对象组决定；配置不参与这一步。
 */
export function collectChartAxisDeclarations(deps: ChartProjectionDeps): ChartAxisDeclarations {
  const panes = deps.kernel.pane.readonly.paneSpecs()
  const workspaceId = resolveChartWorkspaceId(deps.kernel.mode.readonly.dataView())
  const objects = readObjectAxisDeclarations(deps)
  const declaredPaneIds = new Set(objects.map((object) => object.paneId))
  const standalone = readStandaloneDrawingAxes(
    deps,
    panes.map((pane) => pane.id),
    workspaceId,
    declaredPaneIds,
  )
  const axes = resolvePaneAxes(
    panes.map((pane) => pane.id),
    objects,
    standalone,
  )
  return { workspaceId, panes, objects, standalone, axes }
}

/** 捕获一次业务快照；协调者只比较这一份。 */
export function captureChartProjection(deps: ChartProjectionDeps): RuntimeProjectionSnapshot {
  const { kernel } = deps
  const { workspaceId, panes, axes } = collectChartAxisDeclarations(deps)
  const configs = kernel.axesState.readonly.workspaces()[workspaceId]
  const effectiveAxes = new Map<string, ReadonlyArray<PaneAxisSpec>>()
  for (const [paneId, paneAxes] of axes) {
    effectiveAxes.set(
      paneId,
      Object.freeze(
        paneAxes.map((axis) => {
          const config = configs[axis.axisId]
          if (!config)
            throw new KLineChartError(
              GENERIC_ERROR_CODES.INVALID_STATE,
              `轴 ${axis.axisId} 缺少完整配置`,
            )
          return Object.freeze({ ...axis, config })
        }),
      ),
    )
  }
  return {
    panes,
    axes: effectiveAxes,
    indicators: deps.indicatorManager.readRuntimeInputs(),
    pricePaneId: kernel.systemObjects.readonly.pricePaneId(),
    layoutOptions: kernel.options.readonly.options(),
  }
}

/** 行情序列与指标按量纲声明轴，声明只描述事实，不判断显示侧或有效刻度。 */
function readObjectAxisDeclarations(deps: ChartProjectionDeps): ReadonlyArray<ObjectAxisSpec> {
  const { kernel, definitions } = deps
  const pricePaneId = kernel.systemObjects.readonly.pricePaneId()
  const priceDecimalsValue = priceDecimals(
    kernel.dataManager.readonly.currentSpec()?.instrument.tickSize,
  )
  const indicatorAxes = [...kernel.indicator.readonly.instances()]
    .sort((left, right) => left.ordinal - right.ordinal)
    .map((instance) => {
      const definition = definitions.getDefinition(instance.indicatorId)
      const groupKey =
        definition?.category === 'main'
          ? AXIS_GROUP_PRICE
          : indicatorAxisGroupKey(instance.indicatorId)
      const isPriceSeries = instance.paneId === pricePaneId && groupKey === AXIS_GROUP_PRICE
      const priceAxis = definition?.category === 'main'
      return declarationFor({
        objectId: instance.instanceId,
        paneId: instance.paneId,
        groupKey,
        isPriceSeries,
        decimals: priceAxis ? priceDecimalsValue : (definition?.scale?.decimals ?? 2),
        visible: instance.hidden !== true,
        format:
          definition?.scale?.format ??
          (definition?.plots?.format
            ? (
                (format) => (value: number) =>
                  formatPlotValue(format, value, priceDecimalsValue)
              )(definition.plots.format)
            : undefined),
      })
    })
  const seriesState = kernel.systemObjects.readonly.state()
  return [
    declarationFor({
      objectId: CANDLE_LAYER_ID,
      paneId: pricePaneId,
      groupKey: AXIS_GROUP_PRICE,
      isPriceSeries: true,
      decimals: priceDecimalsValue,
      visible: !seriesState.hidden.includes(CANDLE_RENDERER_NAME),
    }),
    ...indicatorAxes,
  ]
}

/** 对象声明只描述身份、角色与展示格式；配置由状态在创建时写入。 */
function declarationFor(input: {
  readonly objectId: string
  readonly paneId: string
  readonly groupKey: string
  readonly isPriceSeries: boolean
  readonly decimals: number
  readonly visible: boolean
  readonly format?: (value: number) => string
}): ObjectAxisSpec {
  return {
    objectId: input.objectId,
    paneId: input.paneId,
    axisId: axisGroupId(input.paneId, input.groupKey),
    isPriceSeries: input.isPriceSeries,
    decimals: input.decimals,
    visible: input.visible,
    ...(input.format === undefined ? {} : { format: input.format }),
  }
}

/**
 * 仅承载绘图的窗格声明自己的共享轴。
 *
 * 只有完全没有对象轴声明的窗格才算独立绘图窗格；价格 Pane 永远有价格轴。
 */
function readStandaloneDrawingAxes(
  deps: ChartProjectionDeps,
  paneIds: readonly string[],
  workspaceId: ChartWorkspaceId,
  declaredPaneIds: ReadonlySet<string>,
): readonly StandaloneAxisDeclaration[] {
  const { kernel } = deps
  const standalonePanes = paneIds.filter((paneId) => !declaredPaneIds.has(paneId))
  if (standalonePanes.length === 0) return []
  const spec = kernel.dataManager.readonly.currentSpec()
  const drawings: DrawingObject[] = [
    ...new Map(
      [
        ...kernel.drawing.readonly.drawings(),
        ...(deps.getDrawingSession()?.getPaintOverlay() ?? []),
      ].map((drawing) => [drawing.id, drawing]),
    ).values(),
  ]
  const scope = {
    workspaceId,
    symbolKey: spec === null ? undefined : symbolSpecIdentityKey(spec),
    period: kernel.mode.readonly.lastBarPeriod(),
  }
  return standalonePanes.flatMap((paneId) => {
    const scoped = filterDrawingsInScope(drawings, { ...scope, paneId })
    if (scoped.length === 0) return []
    return [
      {
        paneId,
        axisId: axisGroupId(paneId, AXIS_GROUP_DRAWING),
        isPriceSeries: false,
        decimals: priceDecimals(spec?.instrument.tickSize),
        visible: scoped.some((drawing) => drawing.visible),
      },
    ]
  })
}
