import type { DrawingStyle } from '@363045841yyt/klinechart-core/controllers'

/**
 * 弹窗与模板共用的可编辑颜色字段；哪些字段真正出现由 Core 的形状样式声明决定，
 * 这里只负责控件名称。
 */
export const drawingColorFields = {
  fill: { label: '背景颜色' },
  stroke: { label: '线条颜色' },
} as const satisfies Partial<Record<keyof DrawingStyle, { label: string }>>

export type DrawingColorField = keyof typeof drawingColorFields
