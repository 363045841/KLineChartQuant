/** 颜色 Token 的唯一注册表：分组、预设项、市场交换对、脚本别名与路径解析都从这里派生。 */
import type { ScriptColorAlias } from '@363045841yyt/klinechart-plot-contracts'
import type { ColorTokens, ColorValue } from './types.js'

type LeafColorPaths<T> = {
  [K in keyof T & string]: T[K] extends ColorValue
    ? K
    : T[K] extends object
      ? `${K}.${LeafColorPaths<T[K]>}`
      : never
}[keyof T & string]

export type ColorTokenPath = LeafColorPaths<ColorTokens>

export const COLOR_PRESET_GROUPS = [
  { id: 'canvas', label: '画布' },
  { id: 'candle', label: 'K线 / 成交量' },
  { id: 'axis', label: '坐标轴' },
  { id: 'interaction', label: '交互 / 标记' },
  { id: 'interface', label: '界面' },
] as const

export type ColorPresetGroupId = (typeof COLOR_PRESET_GROUPS)[number]['id']

export interface ColorPresetItem {
  readonly key: ColorTokenPath
  readonly label: string
  readonly group: ColorPresetGroupId
}

/** 颜色预设编辑器暴露的完整可覆盖颜色路径集合。 */
export const COLOR_PRESET_ITEMS = [
  { key: 'background', label: '背景', group: 'canvas' },
  { key: 'chartBackground', label: '图表背景', group: 'canvas' },
  { key: 'foreground', label: '前景', group: 'canvas' },
  { key: 'gridMajor', label: '主网格线', group: 'canvas' },

  { key: 'candleUpBody', label: '上涨实体', group: 'candle' },
  { key: 'candleUpBorder', label: '上涨边框', group: 'candle' },
  { key: 'candleUpWick', label: '上涨影线', group: 'candle' },
  { key: 'candleDownBody', label: '下跌实体', group: 'candle' },
  { key: 'candleDownBorder', label: '下跌边框', group: 'candle' },
  { key: 'candleDownWick', label: '下跌影线', group: 'candle' },
  { key: 'volumeUp', label: '上涨成交量', group: 'candle' },
  { key: 'volumeDown', label: '下跌成交量', group: 'candle' },
  { key: 'volumeNeutral', label: '持平成交量', group: 'candle' },
  { key: 'performancePositive', label: '正收益', group: 'candle' },
  { key: 'performanceNegative', label: '负收益', group: 'candle' },
  { key: 'performanceNeutral', label: '持平收益', group: 'candle' },

  { key: 'axisText', label: '坐标文字', group: 'axis' },

  { key: 'crosshairLine', label: '十字光标', group: 'interaction' },
  { key: 'crosshairLabelBg', label: '光标标签背景', group: 'interaction' },
  { key: 'crosshairLabelText', label: '光标标签文字', group: 'interaction' },
  { key: 'selectionFill', label: '选区填充', group: 'interaction' },
  { key: 'selectionStroke', label: '选区边框', group: 'interaction' },
  { key: 'tooltipBg', label: '提示背景', group: 'interaction' },
  { key: 'tooltipText', label: '提示文字', group: 'interaction' },
  { key: 'tooltipBorder', label: '提示边框', group: 'interaction' },

  { key: 'avwapLine', label: 'AVWAP 线', group: 'interaction' },
  { key: 'avwapBand', label: 'AVWAP 区域', group: 'interaction' },
  { key: 'mtfOverlay', label: '多周期叠加', group: 'interaction' },

  { key: 'ui.background', label: '页面背景', group: 'interface' },
  { key: 'ui.surface', label: '面板背景', group: 'interface' },
  { key: 'ui.surroundBackground', label: '环绕区域背景', group: 'interface' },
  { key: 'ui.noticeBackground', label: '一般提示背景', group: 'interface' },
  { key: 'ui.inputBackground', label: '输入区域背景', group: 'interface' },
  { key: 'ui.card', label: '卡片背景', group: 'interface' },
  { key: 'ui.border', label: '界面边框', group: 'interface' },
  { key: 'ui.accent', label: '按钮与强调色', group: 'interface' },
  { key: 'ui.controlBackground', label: '控件背景', group: 'interface' },
  { key: 'ui.input', label: '输入框背景', group: 'interface' },
  { key: 'ui.hover', label: '悬停背景', group: 'interface' },
  { key: 'ui.selected', label: '列表选中背景', group: 'interface' },
  { key: 'ui.active', label: '控件开启背景', group: 'interface' },
  { key: 'ui.focus', label: '焦点描边', group: 'interface' },
  { key: 'ui.text', label: '主要文字', group: 'interface' },
  { key: 'ui.muted', label: '辅助文字', group: 'interface' },
  { key: 'ui.onAccent', label: '按钮文字', group: 'interface' },
  { key: 'ui.onActive', label: '开启态文字', group: 'interface' },
] as const satisfies readonly ColorPresetItem[]

export type ColorPresetKey = (typeof COLOR_PRESET_ITEMS)[number]['key']

/** 市场涨跌约定需要成对交换的颜色路径；由唯一注册表声明，不散落在解析逻辑里。 */
export const COLOR_SWAP_PAIRS: ReadonlyArray<readonly [ColorTokenPath, ColorTokenPath]> = [
  ['candleUpBody', 'candleDownBody'],
  ['candleUpBorder', 'candleDownBorder'],
  ['candleUpWick', 'candleDownWick'],
  ['performancePositive', 'performanceNegative'],
  ['timeShareAreaUp', 'timeShareAreaDown'],
  ['volumeUp', 'volumeDown'],
]

const SCRIPT_COLOR_TOKEN_PATHS = {
  red: 'scriptPalette.red',
  deepOrange: 'scriptPalette.deepOrange',
  orange: 'scriptPalette.orange',
  amber: 'scriptPalette.amber',
  yellow: 'scriptPalette.yellow',
  lime: 'scriptPalette.lime',
  lightGreen: 'scriptPalette.lightGreen',
  green: 'scriptPalette.green',
  teal: 'scriptPalette.teal',
  cyan: 'scriptPalette.cyan',
  lightBlue: 'scriptPalette.lightBlue',
  blue: 'scriptPalette.blue',
  indigo: 'scriptPalette.indigo',
  purple: 'scriptPalette.purple',
  pink: 'scriptPalette.pink',
  brown: 'scriptPalette.brown',
  blueGray: 'scriptPalette.blueGray',
  gray: 'scriptPalette.gray',
  foreground: 'foreground',
} as const satisfies Record<ScriptColorAlias, ColorTokenPath>

/** 取色器常用主题色入口；路径直接指向唯一颜色注册表。 */
export const COLOR_PICKER_COMMON_TOKENS: ReadonlyArray<{ path: ColorTokenPath; label: string }> = [
  { path: 'ui.background', label: '背景色' },
  { path: 'ui.text', label: '文字色' },
  { path: 'ui.muted', label: '灰色' },
  { path: 'candleUpBody', label: '上涨色' },
  { path: 'candleDownBody', label: '下跌色' },
  { path: 'palette.i1', label: '常用色 1' },
  { path: 'palette.i2', label: '常用色 2' },
  { path: 'palette.i3', label: '常用色 3' },
  { path: 'palette.i4', label: '常用色 4' },
  { path: 'palette.i5', label: '常用色 5' },
  { path: 'palette.i6', label: '常用色 6' },
  { path: 'palette.i7', label: '常用色 7' },
]

/**
 * 脚本 Color 别名到唯一颜色路径的映射。
 *
 * @param alias `plot-contracts` 声明的脚本颜色别名
 * @returns 对应的颜色 Token 路径
 */
export function scriptColorTokenPath(alias: ScriptColorAlias): ColorTokenPath {
  return SCRIPT_COLOR_TOKEN_PATHS[alias]
}

/**
 * 按点分路径读取最终颜色值。
 *
 * @param colors 当前主题最终颜色快照
 * @param path 颜色 Token 路径
 * @returns 该路径的 CSS 颜色字符串
 */
export function getColorToken(colors: ColorTokens, path: string): ColorValue {
  let node: unknown = colors
  for (const key of path.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, key)) {
      throw new TypeError(`Unknown theme color token: ${path}`)
    }
    node = Reflect.get(node, key)
  }
  if (typeof node !== 'string') throw new TypeError(`Theme token is not a color: ${path}`)
  return node
}

/**
 * 在不可变颜色快照上写入若干路径覆盖值。
 *
 * @param colors 基础主题颜色快照
 * @param overrides 路径到新颜色的覆盖集合
 * @returns 写入覆盖后的新颜色快照
 */
export function applyColorOverrides(
  colors: ColorTokens,
  overrides: Readonly<Record<string, ColorValue>>,
): ColorTokens {
  const entries = Object.entries(overrides)
  if (entries.length === 0) return colors
  const clone = structuredClone(colors)
  for (const [path, value] of entries) {
    const segments = path.split('.')
    let node: unknown = clone
    for (let index = 0; index < segments.length; index++) {
      const segment = segments[index]!
      if (node === null || typeof node !== 'object' || !Object.hasOwn(node, segment)) {
        throw new TypeError(`Unknown theme color token: ${path}`)
      }
      if (index === segments.length - 1) {
        if (typeof Reflect.get(node, segment) !== 'string') {
          throw new TypeError(`Theme token is not a color: ${path}`)
        }
        Reflect.set(node, segment, value)
      } else {
        node = Reflect.get(node, segment)
      }
    }
  }
  return clone
}

/**
 * 按注册表声明的成对路径交换涨跌颜色。
 *
 * @param colors 基础主题颜色快照
 * @returns 交换后的新颜色快照
 */
export function swapColorPairs(colors: ColorTokens): ColorTokens {
  const clone = structuredClone(colors)
  for (const [first, second] of COLOR_SWAP_PAIRS) {
    const a = getColorToken(clone, first)
    const b = getColorToken(clone, second)
    const firstSegments = first.split('.')
    const secondSegments = second.split('.')
    setColorPathMutable(clone, firstSegments, b)
    setColorPathMutable(clone, secondSegments, a)
  }
  return clone
}

/** 在已克隆对象上按路径写入颜色；仅供本模块的变换使用。 */
function setColorPathMutable(target: object, segments: readonly string[], value: ColorValue): void {
  let node: unknown = target
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index]!
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, segment)) {
      throw new TypeError(`Unknown theme color token: ${segments.join('.')}`)
    }
    if (index === segments.length - 1) {
      Reflect.set(node, segment, value)
      return
    }
    node = Reflect.get(node, segment)
  }
}
