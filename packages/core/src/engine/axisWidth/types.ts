// 轴宽估算的输入与输出契约，单位为逻辑像素。

import type { AxisSide } from '../pane/axisGroups.js'

export interface AxisWidths {
  /** 左侧轴带宽度；所有 Pane 共享。 */
  left: number
  /** 右侧轴带宽度；所有 Pane 共享。 */
  right: number
  /** 逐轴列宽；键为轴身份。 */
  byAxis: Readonly<Record<string, number>>
}

/** 单条轴在本帧的标签宽度需求；宽度由轴标签模块按列估算。 */
interface AxisWidthInput {
  readonly axisId: string
  readonly paneId: string
  readonly side: AxisSide
  /** 静态相位（刻度、自由标签）所需宽度。 */
  readonly staticWidth: number
  /** 覆盖相位（最新价、十字线）所需宽度。 */
  readonly overlayWidth: number
}

/** 一次轴宽估算的输入：每帧都是全量标签宽度。 */
export interface AxisWidthFrame {
  readonly axes: ReadonlyArray<AxisWidthInput>
}

/** 单条轴在本 Pane 内的列布局；left 相对所在侧轴带。 */
export interface AxisColumnLayout {
  readonly left: number
  readonly width: number
  readonly side: AxisSide
}
