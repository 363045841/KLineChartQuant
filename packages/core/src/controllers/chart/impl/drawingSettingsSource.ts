/** 图元设置声明的纯派生逻辑：轴可用性判定与刷新签名，不依赖容器或 DOM。 */
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { DrawingObject } from '@/engine/drawing/index.js'
import type { AxisConfigMap } from '@/engine/pane/axisTypes.js'
import { isEffectiveLogScale, type PriceRange } from '@/engine/scale/index.js'

/** 图元渲染轴的当前事实；范围由调用方从对应 Pane 提供。 */
export interface DrawingAxisState {
  readonly axisId: string
  readonly range: PriceRange
}

/** 解析图元的渲染轴与当前显示范围；由控制器注入运行时访问。 */
export type ResolveDrawingAxis = (drawing: DrawingObject) => DrawingAxisState

/**
 * 判断单个图元是否位于实际生效的对数轴上。
 *
 * @param drawing - 目标图元
 * @param axisConfigs - 当前工作区的完整轴配置
 * @param resolveAxis - 解析图元渲染轴与显示范围
 * @returns 已提交刻度为对数且范围为正价格时为 true
 */
export function drawingUsesEffectiveLogAxis(
  drawing: DrawingObject,
  axisConfigs: AxisConfigMap,
  resolveAxis: ResolveDrawingAxis,
): boolean {
  const { axisId, range } = resolveAxis(drawing)
  const config = axisConfigs[axisId]
  if (!config) {
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_STATE, `轴 ${axisId} 缺少完整配置`)
  }
  return isEffectiveLogScale(config.scale.type, range)
}

/**
 * 判断一组图元是否全部位于实际生效的对数轴上。
 *
 * @param ids - 目标图元身份
 * @param drawingsById - 图元文档快照
 * @param axisConfigs - 当前工作区的完整轴配置
 * @param resolveAxis - 解析图元渲染轴与显示范围
 * @returns 全部目标图元有效时为 true；空列表或缺失图元为 false
 */
export function drawingsUseLogAxis(
  ids: ReadonlyArray<string>,
  drawingsById: ReadonlyMap<string, DrawingObject>,
  axisConfigs: AxisConfigMap,
  resolveAxis: ResolveDrawingAxis,
): boolean {
  if (ids.length === 0) return false
  for (const id of ids) {
    const drawing = drawingsById.get(id)
    if (!drawing) return false
    if (!drawingUsesEffectiveLogAxis(drawing, axisConfigs, resolveAxis)) return false
  }
  return true
}

/** 图元设置刷新签名的输入；只包含影响轴可用性与周期投影的事实。 */
export interface DrawingSettingsKeyInput {
  readonly drawings: ReadonlyArray<DrawingObject>
  readonly axisConfigs: AxisConfigMap
  readonly symbolKey: string | null
  readonly period: string
  readonly resolveAxis: ResolveDrawingAxis
}

/**
 * 生成图元设置声明的刷新签名；内容不变时返回相同字符串。
 *
 * @param input - 当前图元、轴配置与标的选择
 * @returns 供 Core 响应式来源比较的稳定签名
 */
export function buildDrawingSettingsKey(input: DrawingSettingsKeyInput): string {
  const drawingFacts = input.drawings
    .map((drawing) => {
      const logAxis = drawingUsesEffectiveLogAxis(drawing, input.axisConfigs, input.resolveAxis)
      return `${drawing.id}@${drawing.paneId}@${logAxis ? '1' : '0'}`
    })
    .sort()
  const symbolKey = input.symbolKey === null ? '' : input.symbolKey
  return [symbolKey, input.period, drawingFacts.join(',')].join('|')
}
