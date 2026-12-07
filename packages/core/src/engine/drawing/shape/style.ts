/**
 * 绘图样式的唯一声明：字段、默认值、编辑约束与选项都在这里。
 *
 * `DRAWING_STYLE_FIELDS` 是所有样式属性的目录；`defaultStyleSpec` 只是按能力选择其中一组，
 * 设置面板、默认样式、写入校验和 Agent schema 全部从同一份目录派生。
 */

import type {
  DrawingArrow,
  DrawingStyle,
  DrawingStrokeStyle,
} from '@363045841yyt/klinechart-plot-contracts'
import {
  DEFAULT_DRAWING_FILL_ALPHA,
  DEFAULT_DRAWING_FONT_SIZE,
  DEFAULT_DRAWING_STROKE,
  DEFAULT_DRAWING_STROKE_WIDTH,
  withAlpha,
} from '@/foundation/tokens/index.js'

/** 文本类样式分组；设置层据此把文字外观归入文本页。 */
export const DRAWING_TEXT_STYLE_GROUP = '文字'

/** 目录里的样式路径；新增属性只改这里。 */
export type DrawingStyleFieldPath =
  | 'stroke'
  | 'strokeWidth'
  | 'strokeStyle'
  | 'arrow'
  | 'fill'
  | 'textColor'
  | 'fontSize'
  | 'bold'
  | 'italic'

interface StyleFieldBase {
  readonly path: DrawingStyleFieldPath
  readonly label: string
  readonly group: string
}

export interface ColorStyleField extends StyleFieldBase {
  readonly kind: 'color'
  readonly defaultValue: string
}

export interface NumberStyleField extends StyleFieldBase {
  readonly kind: 'number'
  readonly min: number
  readonly max: number
  readonly step: number
  readonly defaultValue: number
}

export interface LineStyleField extends StyleFieldBase {
  readonly kind: 'lineStyle'
  readonly options: ReadonlyArray<{ readonly value: DrawingStrokeStyle; readonly label: string }>
  readonly defaultValue: DrawingStrokeStyle
}

export interface SelectStyleField extends StyleFieldBase {
  readonly kind: 'select'
  readonly options: ReadonlyArray<{ readonly value: DrawingArrow; readonly label: string }>
  readonly defaultValue: DrawingArrow
}

export interface BooleanStyleField extends StyleFieldBase {
  readonly kind: 'boolean'
  readonly defaultValue: boolean
}

export type StyleFieldSpec =
  | ColorStyleField
  | NumberStyleField
  | LineStyleField
  | SelectStyleField
  | BooleanStyleField

/** 线型选项同时用于设置面板与写入校验。 */
export const DRAWING_LINE_STYLE_OPTIONS: ReadonlyArray<{
  readonly value: DrawingStrokeStyle
  readonly label: string
}> = [
  { value: 'solid', label: '实线' },
  { value: 'dashed', label: '虚线' },
  { value: 'dotted', label: '点线' },
]

/** 箭头选项与契约值表同源。 */
export const DRAWING_ARROW_OPTIONS: ReadonlyArray<{
  readonly value: DrawingArrow
  readonly label: string
}> = [
  { value: 'none', label: '无' },
  { value: 'start', label: '起点' },
  { value: 'end', label: '终点' },
  { value: 'both', label: '两端' },
]

/** 全部样式字段的唯一目录。 */
export const DRAWING_STYLE_FIELDS: Readonly<
  Record<DrawingStyleFieldPath, StyleFieldSpec>
> = Object.freeze({
  stroke: { path: 'stroke', kind: 'color', label: '线条颜色', group: '描边', defaultValue: DEFAULT_DRAWING_STROKE },
  strokeWidth: {
    path: 'strokeWidth',
    kind: 'number',
    label: '线宽',
    group: '描边',
    min: 1,
    max: 10,
    step: 1,
    defaultValue: DEFAULT_DRAWING_STROKE_WIDTH,
  },
  strokeStyle: {
    path: 'strokeStyle',
    kind: 'lineStyle',
    label: '线型',
    group: '描边',
    options: DRAWING_LINE_STYLE_OPTIONS,
    defaultValue: 'solid',
  },
  arrow: {
    path: 'arrow',
    kind: 'select',
    label: '箭头',
    group: '描边',
    options: DRAWING_ARROW_OPTIONS,
    defaultValue: 'none',
  },
  fill: {
    path: 'fill',
    kind: 'color',
    label: '填充颜色',
    group: '填充',
    defaultValue: withAlpha(DEFAULT_DRAWING_STROKE, DEFAULT_DRAWING_FILL_ALPHA),
  },
  textColor: { path: 'textColor', kind: 'color', label: '文字颜色', group: DRAWING_TEXT_STYLE_GROUP, defaultValue: DEFAULT_DRAWING_STROKE },
  fontSize: {
    path: 'fontSize',
    kind: 'number',
    label: '字号',
    group: DRAWING_TEXT_STYLE_GROUP,
    min: 8,
    max: 48,
    step: 1,
    defaultValue: DEFAULT_DRAWING_FONT_SIZE,
  },
  bold: { path: 'bold', kind: 'boolean', label: '粗体', group: DRAWING_TEXT_STYLE_GROUP, defaultValue: false },
  italic: { path: 'italic', kind: 'boolean', label: '斜体', group: DRAWING_TEXT_STYLE_GROUP, defaultValue: false },
})

/** 一个形状的样式声明：字段列表 + 由目录推导的完整默认样式。 */
export interface StyleSpec {
  readonly fields: readonly StyleFieldSpec[]
  defaults(): DrawingStyle
}

/** 从字段目录推导默认样式；不保留第二份默认对象。 */
function styleDefaults(fields: readonly StyleFieldSpec[]): DrawingStyle {
  const style: Record<string, unknown> = { stroke: DEFAULT_DRAWING_STROKE }
  for (const field of fields) style[field.path] = field.defaultValue
  return style as DrawingStyle
}

/**
 * 合并默认样式与已有值；`undefined` 视为未设置。
 *
 * `inherit` 是显式语义，在归一化边界解析成实际颜色，不留给消费层兜底。
 */
export function resolveDrawingStyle(
  spec: StyleSpec,
  style: DrawingStyle,
): DrawingStyle {
  const resolved = spec.defaults() as DrawingStyle & Record<string, unknown>
  for (const [key, value] of Object.entries(style)) {
    if (value !== undefined) resolved[key] = value
  }
  if (resolved.fill === 'inherit') {
    resolved.fill = withAlpha(String(resolved.stroke), DEFAULT_DRAWING_FILL_ALPHA)
  }
  if (resolved.textColor === 'inherit') resolved.textColor = resolved.stroke
  return resolved
}

/**
 * 按能力从目录选取样式字段。
 *
 * @param options 描边/填充/文字/箭头能力；颜色字段可按形状关闭
 * @returns 字段列表与默认样式
 */
export function defaultStyleSpec(
  options: {
    stroke?: boolean
    fill?: boolean
    text?: boolean
    arrow?: boolean
    arrowDefault?: DrawingArrow
    strokeColor?: boolean
    strokeStyle?: boolean
    textColor?: boolean
    fontSize?: boolean
    /** 按形状覆盖默认值；字段仍来自目录，不新增第二份字段声明。 */
    defaults?: Partial<Record<DrawingStyleFieldPath, string | number | boolean>>
  } = {},
): StyleSpec {
  const paths: DrawingStyleFieldPath[] = []
  if (options.stroke ?? true) {
    if (options.strokeColor !== false) paths.push('stroke')
    paths.push('strokeWidth')
    if (options.strokeStyle !== false) paths.push('strokeStyle')
    if (options.arrow) paths.push('arrow')
  }
  if (options.fill) paths.push('fill')
  if (options.text ?? true) {
    if (options.textColor !== false) paths.push('textColor')
    if (options.fontSize !== false) paths.push('fontSize')
    paths.push('bold', 'italic')
  }
  const fields = paths.map((path) => DRAWING_STYLE_FIELDS[path])
  return {
    fields,
    defaults: () =>
      ({
        ...styleDefaults(fields),
        ...(options.arrow && options.arrowDefault ? { arrow: options.arrowDefault } : {}),
        ...options.defaults,
      }) as DrawingStyle,
  }
}

/** 目录里全部样式字段；Agent schema 从这里派生。 */
export function allStyleFields(): readonly StyleFieldSpec[] {
  return Object.values(DRAWING_STYLE_FIELDS)
}
