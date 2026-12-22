/**
 * 颜色值的唯一解析与规范化入口：token 表达式、脚本别名与 CSS 颜色都在这里归一化。
 *
 * 边界写入统一转成规范颜色值：
 * - `@token:path` 保持主题引用；
 * - `@alias` / `@aliasAA` 保持脚本主题别名；
 * - 具体颜色统一成小写 `#rrggbb` 或 `#rrggbbaa`。
 */
import { parseScriptColor } from '@363045841yyt/klinechart-plot-contracts'
import { CSS_NAMED_COLORS } from './cssNamedColors.js'

/** 具体颜色的不透明基色与解析后的 alpha（0..1）。 */
export interface ParsedLiteralColor {
  readonly base: string
  readonly alpha: number
}

export type ParsedColorValue =
  | { readonly kind: 'token'; readonly path: string }
  | { readonly kind: 'alias'; readonly alias: string; readonly alpha: string }
  | { readonly kind: 'literal'; readonly literal: ParsedLiteralColor }

/** 把 0..1 的 alpha 转成两位十六进制；越界值直接报错，不静默裁剪。 */
export function alphaByte(alpha: number): string {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new TypeError(`Alpha must be finite and between 0 and 1: ${alpha}`)
  }
  return Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')
}

/** 限制到闭区间，浮点误差可能与边界差一丝。 */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

/** 把 RGB 字节编码成小写六位 hex。 */
function rgbHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, '0'))
    .join('')}`
}

/** 解析十六进制颜色；支持 3/4/6/8 位。 */
function parseHex(value: string): ParsedLiteralColor | null {
  if (!/^#[0-9a-f]{3,8}$/i.test(value)) return null
  const raw = value.slice(1).toLowerCase()
  if (raw.length === 3 || raw.length === 4) {
    const channels = [...raw].map((char) => char + char)
    return {
      base: `#${channels.slice(0, 3).join('')}`,
      alpha: channels.length === 4 ? Number.parseInt(channels[3]!, 16) / 255 : 1,
    }
  }
  if (raw.length === 6) return { base: `#${raw}`, alpha: 1 }
  if (raw.length === 8) {
    return { base: `#${raw.slice(0, 6)}`, alpha: Number.parseInt(raw.slice(6), 16) / 255 }
  }
  return null
}

/** 解析数值 token，支持小数和百分比。 */
function parseNumericToken(
  token: string,
): { readonly value: number; readonly percent: boolean } | null {
  const match = /^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(%?)$/i.exec(token.trim())
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? { value, percent: match[2] === '%' } : null
}

/** 解析 alpha：0..1 数字或百分比，超出范围按 CSS 规则截到 0..1。 */
function parseAlpha(token: string): number | null {
  const parsed = parseNumericToken(token)
  if (!parsed) return null
  return clamp(parsed.percent ? parsed.value / 100 : parsed.value, 0, 1)
}

/** 拆分函数参数，兼容逗号与空格写法以及斜杠 alpha。 */
function splitFunctionArguments(
  body: string,
): { channels: string[]; alpha?: string } | null {
  const slashParts = body.split('/')
  if (slashParts.length > 2) return null
  const withoutAlpha = slashParts[0]!.trim()
  if (withoutAlpha.length === 0) return null
  const channels = withoutAlpha.includes(',')
    ? withoutAlpha.split(',').map((part) => part.trim())
    : withoutAlpha.split(/\s+/)
  if (channels.some((part) => part.length === 0)) return null
  return {
    channels,
    ...(slashParts.length === 2 ? { alpha: slashParts[1]!.trim() } : {}),
  }
}

/** 解析 rgb()/rgba()。 */
function parseRgb(body: string): ParsedLiteralColor | null {
  const split = splitFunctionArguments(body)
  if (!split) return null
  const channels = [...split.channels]
  let alphaText = split.alpha
  if (channels.length === 4) {
    if (alphaText !== undefined) return null
    alphaText = channels.pop()
  }
  if (channels.length !== 3) return null
  const rgb: number[] = []
  for (const token of channels) {
    const parsed = parseNumericToken(token)
    if (!parsed) return null
    rgb.push(parsed.percent ? (parsed.value / 100) * 255 : parsed.value)
  }
  const alpha = alphaText === undefined ? 1 : parseAlpha(alphaText)
  if (alpha === null) return null
  return { base: rgbHex(rgb[0]!, rgb[1]!, rgb[2]!), alpha }
}

/** 解析色相角度，支持 deg/grad/rad/turn。 */
function parseHue(token: string): number | null {
  const match = /^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/i.exec(
    token.trim(),
  )
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value)) return null
  switch (match[2]?.toLowerCase()) {
    case 'grad':
      return value * 0.9
    case 'rad':
      return (value * 180) / Math.PI
    case 'turn':
      return value * 360
    default:
      return value
  }
}

/** 解析 hsl()/hsla() 并转成 RGB。 */
function parseHsl(body: string): ParsedLiteralColor | null {
  const split = splitFunctionArguments(body)
  if (!split) return null
  const channels = [...split.channels]
  let alphaText = split.alpha
  if (channels.length === 4) {
    if (alphaText !== undefined) return null
    alphaText = channels.pop()
  }
  if (channels.length !== 3) return null
  const hue = parseHue(channels[0]!)
  const saturationToken = parseNumericToken(channels[1]!)
  const lightnessToken = parseNumericToken(channels[2]!)
  if (hue === null || !saturationToken || !lightnessToken) return null
  const saturation = clamp(saturationToken.value / 100, 0, 1)
  const lightness = clamp(lightnessToken.value / 100, 0, 1)
  const alpha = alphaText === undefined ? 1 : parseAlpha(alphaText)
  if (alpha === null) return null
  const normalizedHue = ((hue % 360) + 360) % 360
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const secondary = chroma * (1 - Math.abs(((normalizedHue / 60) % 2) - 1))
  const offset = lightness - chroma / 2
  const sector = normalizedHue / 60
  const [red, green, blue] =
    sector < 1
      ? [chroma, secondary, 0]
      : sector < 2
        ? [secondary, chroma, 0]
        : sector < 3
          ? [0, chroma, secondary]
          : sector < 4
            ? [0, secondary, chroma]
            : sector < 5
              ? [secondary, 0, chroma]
              : [chroma, 0, secondary]
  return {
    base: rgbHex((red + offset) * 255, (green + offset) * 255, (blue + offset) * 255),
    alpha,
  }
}

/** 解析任意 CSS 具体颜色。 */
function parseLiteral(value: string): ParsedLiteralColor {
  const trimmed = value.trim()
  if (trimmed.length === 0) throw new TypeError(`Unsupported color value: ${value}`)
  if (trimmed.toLowerCase() === 'transparent') return { base: '#000000', alpha: 0 }
  const named = CSS_NAMED_COLORS[trimmed.toLowerCase()]
  if (named) return { base: rgbHex(named[0], named[1], named[2]), alpha: 1 }
  const hex = parseHex(trimmed)
  if (hex) return hex
  const fn = /^(rgba?|hsla?)\(([^()]*)\)$/i.exec(trimmed)
  if (fn) {
    const result = fn[1]!.toLowerCase().startsWith('rgb') ? parseRgb(fn[2]!) : parseHsl(fn[2]!)
    if (result) return result
  }
  throw new TypeError(`Unsupported color value: ${value}`)
}

/**
 * 解析任意颜色值为结构化结果。
 *
 * @param value token 路径、脚本别名或 CSS 颜色字符串
 * @returns 解析结果；非法值直接抛出 TypeError
 */
export function parseColorValue(value: string): ParsedColorValue {
  const trimmed = value.trim()
  if (trimmed.length === 0) throw new TypeError(`Unsupported color value: ${value}`)
  if (trimmed.startsWith('@token:')) {
    const path = trimmed.slice('@token:'.length)
    if (!/^[A-Za-z0-9_.]+$/.test(path)) throw new TypeError(`Invalid theme color token: ${value}`)
    return { kind: 'token', path }
  }
  if (trimmed.startsWith('@')) {
    const parsed = parseScriptColor(trimmed)
    if (parsed.kind === 'alias') {
      return { kind: 'alias', alias: parsed.alias, alpha: parsed.alpha.toLowerCase() }
    }
  }
  return { kind: 'literal', literal: parseLiteral(trimmed) }
}

/**
 * 把任意允许的颜色输入规范成唯一存储格式。
 *
 * @param value token 路径、脚本别名或任意 CSS 颜色字符串
 * @returns `@token:path`、`@alias[AA]` 或规范小写 hex
 */
export function normalizeColorValue(value: string): string {
  const parsed = parseColorValue(value)
  if (parsed.kind === 'token') return `@token:${parsed.path}`
  if (parsed.kind === 'alias') return `@${parsed.alias}${parsed.alpha}`
  const { base, alpha } = parsed.literal
  return alpha >= 1 ? base : `${base}${alphaByte(alpha)}`
}

/**
 * 取出可做透明度合成的基色与实际 alpha；token 必须先在主题解析边界落成具体色值。
 *
 * @param value 规范颜色值、CSS 颜色或脚本别名
 * @returns 基色与 alpha（0..1）
 */
export function parseAlphaColor(value: string): ParsedLiteralColor {
  const parsed = parseColorValue(value)
  if (parsed.kind === 'token') {
    throw new TypeError(`Theme color token must be resolved before alpha composition: ${value}`)
  }
  if (parsed.kind === 'alias') {
    return {
      base: `@${parsed.alias}`,
      alpha: parsed.alpha === '' ? 1 : Number.parseInt(parsed.alpha, 16) / 255,
    }
  }
  return parsed.literal
}
