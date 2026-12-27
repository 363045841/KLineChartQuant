/**
 * 图表轴布局模块入口。
 */
export type { ChartAxisBand, ChartAxisBandKind, ChartAxisLayout } from './types.js'
export {
  chartAxisLayoutEqual,
  createChartAxisLayout,
  createEmptyChartAxisLayout,
  freezeChartAxisLayout,
} from './impl/chartAxisLayout.js'
