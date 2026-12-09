/** 窗口几何与共享对象轴资源；容器没有主副身份，也不创建默认轴。 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { PaneCapabilities } from '../../../../foundation/plugin/index.js'
import type { AxisColumnLayout } from '../../../axisWidth/types.js'
import { PriceScale } from '../../../scale/index.js'
import type { AxisSide } from '../../axisGroups.js'
import type { PaneAxisColumn } from '../../types.js'

/**
 * 更新级别枚举 - 用于双层 Canvas 架构
 * Main: 只更新主画布（K线、指标等静态内容）
 * Overlay: 只更新覆盖层（十字线、Tooltip等动态内容）
 * All: 更新所有层
 */
export enum UpdateLevel {
  Main = 'main',
  Overlay = 'overlay',
  All = 'all',
}

export interface PaneInitOptions {
  capabilities?: Partial<PaneCapabilities>
}

function defaultCapabilities(): PaneCapabilities {
  return {
    supportsPriceTranslate: true,
  }
}

/**
 * Pane：代表一个窗口区域。
 *
 * 所有轴均由对象声明，经统一轴 API 投影，不从 Pane 身份推断。
 */
export class Pane {
  readonly id: string
  readonly capabilities: PaneCapabilities
  top = 0
  height = 0

  private axisScales = new Map<string, PriceScale>()
  /** 每条轴声明的显示侧；列布局与绘制共用这一份。 */
  private axisSides = new Map<string, AxisSide>()
  /** 对象 → 轴身份；绘图等派生对象借用已有轴，不自行派生。 */
  private readonly objectAxes = new Map<string, string>()
  /** 绑定签名：只有对象归属、轴顺序或显示侧变化时才重建轴资源。 */
  private axisSignature = ''
  /** 已提交的轴列布局：绘制、命中与宿主控件区共用这一份。 */
  private committedColumns: ReadonlyArray<PaneAxisColumn> = []
  private committedAxisLayout: Readonly<Record<string, AxisColumnLayout>> = {}
  private committedLeftAxisWidth = 0
  private committedRightAxisWidth = 0
  private committedPrimaryAxisId: string | null = null
  private paddingTop = 0
  private paddingBottom = 0

  /** 空容器没有隐式轴；交互只在已有坐标对象的区域解析数值。 */
  get hasAxes(): boolean {
    return this.axisScales.size > 0
  }

  /** 窗格主轴：投影显式给出，消费方不再按轴数组顺序猜测。 */
  get primaryAxisId(): string | null {
    return this.committedPrimaryAxisId
  }

  /** 全部轴；顺序即声明顺序。显示侧与轴资源同批写入，缺失即为非法状态。 */
  get axes(): ReadonlyArray<{
    readonly axisId: string
    readonly yAxis: PriceScale
    readonly side: AxisSide
  }> {
    return [...this.axisScales].map(([axisId, yAxis]) => {
      const side = this.axisSides.get(axisId)
      if (side === undefined)
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_STATE,
          `Pane ${this.id} 的轴 ${axisId} 缺少显示侧`,
        )
      return { axisId, yAxis, side }
    })
  }

  /** 对象绑定的轴身份；未绑定的对象返回 null，由调用方决定是否降级。 */
  objectAxis(objectId: string): string | null {
    return this.objectAxes.get(objectId) ?? null
  }

  /** 已提交的轴列几何；left 相对所在侧轴带。 */
  get axisColumns(): ReadonlyArray<PaneAxisColumn> {
    return this.committedColumns
  }

  /** 已提交的轴列布局表；按 axisId 寻址。 */
  get axisLayout(): Readonly<Record<string, AxisColumnLayout>> {
    return this.committedAxisLayout
  }

  /** 左轴带宽度。 */
  get leftAxisWidth(): number {
    return this.committedLeftAxisWidth
  }

  /** 右轴带宽度。 */
  get rightAxisWidth(): number {
    return this.committedRightAxisWidth
  }

  /**
   * 应用本帧轴宽提交。
   *
   * @param columns 由布局函数生成的列几何，left 相对所在侧轴带
   * @param leftAxisWidth 左侧轴带宽度
   * @param rightAxisWidth 右侧轴带宽度
   */
  setAxisColumns(
    columns: ReadonlyArray<PaneAxisColumn>,
    leftAxisWidth: number,
    rightAxisWidth: number,
  ): void {
    this.committedColumns = columns
    this.committedAxisLayout = Object.fromEntries(
      columns.map((column) => [
        column.axisId,
        { left: column.left, width: column.width, side: column.side },
      ]),
    )
    this.committedLeftAxisWidth = leftAxisWidth
    this.committedRightAxisWidth = rightAxisWidth
  }

  constructor(id: string, options: PaneInitOptions = {}) {
    this.id = id
    this.capabilities = {
      ...defaultCapabilities(),
      ...(options.capabilities ?? {}),
    }
  }

  /** 按明确身份取轴；不存在时抛异常，不能替换为其他对象的轴。 */
  axis(axisId: string): PriceScale {
    const axis = this.axisScales.get(axisId)
    if (!axis)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.NOT_REGISTERED,
        `Pane ${this.id} 中不存在轴 ${axisId}`,
      )
    return axis
  }

  /**
   * 应用窗格轴及其数据对象绑定。
   *
   * 保留已有轴实例及其范围，按声明顺序排列轴列。
   *
   * @param axes 窗格轴、显示侧及其绑定对象
   * @param primaryAxisId 投影显式给出的主轴；空窗格为 null
   * @returns 轴列表、主轴或对象绑定是否变化
   */
  setAxes(
    axes: ReadonlyArray<{
      readonly objectIds: readonly string[]
      readonly axisId: string
      readonly side: AxisSide
    }>,
    primaryAxisId: string | null,
  ): boolean {
    const signature = JSON.stringify(
      axes.map(({ axisId, objectIds, side }) => [axisId, objectIds, side]),
    )
    if (signature === this.axisSignature && primaryAxisId === this.committedPrimaryAxisId)
      return false
    const scales = new Map<string, PriceScale>()
    const sides = new Map<string, AxisSide>()
    const objectAxes = new Map<string, string>()
    for (const { axisId, objectIds, side } of axes) {
      let scale = this.axisScales.get(axisId)
      if (scale === undefined) {
        scale = new PriceScale()
        scale.setHeight(this.height)
        scale.setContentInsets(this.paddingTop, this.paddingBottom)
      }
      scales.set(axisId, scale)
      sides.set(axisId, side)
      for (const objectId of objectIds) objectAxes.set(objectId, axisId)
    }
    this.axisSignature = signature
    this.committedPrimaryAxisId = primaryAxisId
    this.axisScales = scales
    this.axisSides = sides
    this.objectAxes.clear()
    for (const [objectId, axisId] of objectAxes) this.objectAxes.set(objectId, axisId)
    return true
  }

  /**
   * 设置 pane 的垂直布局
   * @param top 相对 plotCanvas 顶部的偏移（逻辑像素）
   * @param height pane 高度（逻辑像素）
   */
  setLayout(top: number, height: number) {
    this.top = top
    this.height = Math.max(0, height)
    for (const axis of this.axisScales.values()) axis.setHeight(this.height)
  }

  /**
   * 设置 pane 内容区的上下内缩。
   * @param top 上内缩：视觉留白
   * @param bottom 下内缩：视觉留白
   */
  setContentInsets(top: number, bottom: number) {
    this.paddingTop = top
    this.paddingBottom = bottom
    for (const axis of this.axisScales.values()) axis.setContentInsets(top, bottom)
  }
}
