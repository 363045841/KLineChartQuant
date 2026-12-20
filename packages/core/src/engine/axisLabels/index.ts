/**
 * 轴标签模块唯一公开入口。
 *
 * 契约在 `./types.ts`，实现按收集、解析/测量、布局、绘制分布在 `impl/`；
 * 模块外只允许依赖本文件。
 */

export { collectAxisLabels } from './impl/collect.js'
export { createValueProjection } from './impl/format.js'
export { layoutTimeAxisLabels, layoutValueAxisLabels } from './impl/layout.js'
export { measureAxisLabels } from './impl/measure.js'
export { paintAxisLabels } from './impl/paint.js'
export { resolveAxisPalette } from './impl/palette.js'
export type {
  AxisColumnPalette,
  AxisLabel,
  AxisLabelColors,
  AxisLabelsFrame,
  PlacedAxisLabel,
  TimeAxisColumn,
  TimeAxisLabel,
  TimeAxisLabelInput,
  ValueAxisColumn,
  ValueAxisLabel,
  ValueAxisLabelInput,
  ValueAxisProjection,
} from './types.js'
