/**
 * 图表轴布局快照契约：Core 统一产出左右轴带、角落带与时间轴高度，UI/渲染消费同一份几何。
 */
import type { AxisSide } from '../pane/axisGroups.js'
import type { PaneAxisColumn } from '../pane/types.js'

/** 轴带类型：pane 属于绘图区轴列，corner 是底部时间轴右侧的角落格。 */
export type ChartAxisBandKind = 'pane' | 'corner'

/** 单条轴带：精确的纵向矩形与该侧轴列矩形来自 Core 已提交布局。 */
export interface ChartAxisBand {
  readonly key: string
  readonly kind: ChartAxisBandKind
  readonly side: AxisSide
  readonly top: number
  readonly height: number
  readonly columns: ReadonlyArray<PaneAxisColumn>
}

/** 图表完整轴布局快照；左右轴宿主宽度与时间轴高度同属这一份事实来源。 */
export interface ChartAxisLayout {
  readonly leftWidth: number
  readonly rightWidth: number
  readonly timeAxisHeight: number
  readonly bands: ReadonlyArray<ChartAxisBand>
}
