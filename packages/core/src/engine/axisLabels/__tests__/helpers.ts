/** 轴标签测试共享夹具：列几何、主题色与收集输入，用例只声明差异。 */
import type { RenderContext } from '@/foundation/plugin/index'
import type {
  AxisLabelColors,
  TimeAxisColumn,
  TimeAxisLabel,
  TimeAxisLabelInput,
  ValueAxisColumn,
  ValueAxisLabelInput,
} from '../index.js'

/** 测试用标签主题色；来源只消费这些解析后的值。 */
export const TEST_COLORS: AxisLabelColors = {
  crosshairBackground: '#135',
  upBackground: '#0a0',
  downBackground: '#a00',
}

/** 构造 1 价格 = 10 像素的值轴列；底色块铺满列宽。 */
export function createValueAxisColumn(
  options: {
    contentTop?: number
    contentBottom?: number
    width?: number
    offsetX?: number
  } = {},
): ValueAxisColumn {
  return {
    dpr: 1,
    width: options.width ?? 60,
    contentTop: options.contentTop ?? 0,
    contentBottom: options.contentBottom ?? 200,
    offsetX: options.offsetX ?? 0,
    projection: {
      yFor: (value) => value * 10,
      textFor: (value) => value.toFixed(2),
    },
    palette: { text: '#111', onBackground: '#fff' },
  }
}

/** 构造时间轴列：1 槽位 = 10 像素。 */
export function createTimeAxisColumn(width = 200, height = 24): TimeAxisColumn {
  return {
    dpr: 1,
    width,
    height,
    projection: { xFor: (index) => index * 10 },
    palette: { text: '#111', onBackground: '#fff' },
  }
}

/** 构造值轴标签输入，只覆盖用例声明的差异。 */
export function createValueLabelInput(
  context: RenderContext,
  overrides: Partial<ValueAxisLabelInput> = {},
): ValueAxisLabelInput {
  return {
    pane: context.pane,
    axes: [],
    axisTicks: new Map(),
    data: context.data,
    dataView: context.dataView,
    visibleRange: { start: 0, end: context.data.length },
    indicatorState: { get: () => undefined },
    crosshairY: null,
    active: true,
    drawingLabels: [],
    countdown: null,
    colors: TEST_COLORS,
    ...overrides,
  }
}

/** 构造时间轴标签输入，只覆盖用例声明的差异。 */
export function createTimeLabelInput(
  context: RenderContext,
  overrides: Partial<TimeAxisLabelInput> = {},
): TimeAxisLabelInput {
  return {
    period: context.period,
    data: context.data,
    dataView: context.dataView,
    marketSession: context.marketSession,
    timeFormatter: context.displayTimeFormatter,
    timeTicks: context.timeTicks,
    timeShareGeometry: context.timeShareGeometry ?? null,
    timeAxisWidth: context.paneWidth,
    worldXToLogical: (worldX) => context.coordinates.xToLogical(worldX - context.scrollLeft),
    logicalToTime: (index) => context.coordinates.logicalToTime(index),
    crosshairIndex: null,
    drawingLabels: [],
    crosshairBackground: TEST_COLORS.crosshairBackground,
    ...overrides,
  }
}

/** 取时间轴刻度文本：无底色即刻度标签。 */
export function timeTickTexts(labels: readonly TimeAxisLabel[]): string[] {
  return labels.filter((label) => label.background === undefined).map((label) => label.text)
}

/** 取时间轴十字线签文本：唯一带底色标签。 */
export function crosshairTimeText(labels: readonly TimeAxisLabel[]): string | undefined {
  return labels.find((label) => label.background !== undefined)?.text
}
