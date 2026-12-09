/**
 * 指标渲染器 Layer 工厂。
 *
 * 指标定义的 `rendererFactory` 直接返回原生 `Layer`；本工厂负责两处：
 * 按显式 role 覆盖 role，以及按 `visiblePeriods` 拦截不在当前周期内的绘制。
 * 绘制前统一绑定指标轴，渲染器只消费绑定上下文。
 */

import type { TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
import type { BoundRenderContext, RenderContext } from '@/foundation/plugin/index.js'
import type { Layer, RenderObjectDescriptor } from '@/rendering/scene/types.js'
import { bindRenderAxis } from '../../../foundation/geometry/axisBinding.js'
import { createIndicatorLayerId } from '../../indicators/indicatorLayerNaming.js'
import type { IndicatorMetadata } from '../../indicators/indicatorMetadata.js'
import { isIndicatorVisibleOnPeriod } from '../../indicators/indicatorPeriodVisibility.js'
import type { IndicatorRendererOptions, RenderableIndicator } from './types.js'

/** createIndicatorLayer 选项：指标渲染器参数 + 目标 role。 */
export interface IndicatorLayerOptions extends Omit<IndicatorRendererOptions, 'layerId'> {
  definition: RenderableIndicator
  timeframeVisibility?: TimeframeVisibility | undefined
  /** 显式 Layer role；缺省沿用渲染器按 pane 推导的结果（main → primary）。 */
  role?: Layer['role']
  /** 业务对象身份与命令；轴层等装饰层不提供，因此不进入对象树。 */
  object?: RenderObjectDescriptor
}

/**
 * 用可见范围包一层 paint；未声明范围时直接复用原 Layer，避免每帧多一次判断。
 * @param layer 原始渲染器 Layer
 * @param definition 指标定义
 * @returns 受可见范围约束的 Layer
 */
function withPeriodVisibility(
  layer: Layer<BoundRenderContext>,
  definition: IndicatorMetadata,
  timeframeVisibility: TimeframeVisibility | undefined,
): Layer<BoundRenderContext> {
  const ranges = definition.visiblePeriods
  if (!ranges?.length && (!timeframeVisibility || timeframeVisibility.mode === 'all')) return layer
  return {
    ...layer,
    paint: (context) => {
      if (!isIndicatorVisibleOnPeriod(context.period, ranges, timeframeVisibility)) return
      layer.paint(context)
    },
  }
}

/**
 * 由指标定义创建 Layer。
 * 主图与副图共用定义工厂，名称由目录统一解析。
 */
export function createIndicatorLayer(options: IndicatorLayerOptions): Layer<RenderContext> {
  const { definition, role } = options
  const layerId = createIndicatorLayerId(
    definition.getRendererName,
    definition.name,
    options.paneId,
    options.instanceId,
  )
  const created = definition.rendererFactory({
    paneId: options.paneId,
    indicatorId: options.indicatorId,
    instanceId: options.instanceId,
    axisId: options.axisId,
    layerId,
    params: options.params,
  })
  const layer = withPeriodVisibility(created, definition, options.timeframeVisibility)
  const identity = {
    id: layerId,
    pane: options.paneId,
    role: role ?? layer.role,
  }
  // 所有用户工厂都由框架绑定目标窗格与坐标轴，第三方不需要另写迁移逻辑。
  return {
    ...layer,
    ...identity,
    object: options.object,
    paint: (context: RenderContext) => layer.paint(bindRenderAxis(context, options.axisId)),
  }
}
