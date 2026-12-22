/**
 * 绘图颜色透明度的唯一实现：alpha 只存在于颜色值里，不再有第二份透明度字段。
 *
 * 支持脚本别名、hex、rgb()/rgba()、hsl()/hsla() 与 CSS 命名颜色；
 * 输出统一为带两位 alpha 的 hex（脚本别名保留别名后缀），供画布直接消费。
 */

import { parseScriptColor } from '@363045841yyt/klinechart-plot-contracts'
import { CSS_NAMED_COLORS } from './cssNamedColors.js'

/** 解析后的不透明基色与实际 alpha；基色不含 alpha 后缀。 */
interface ParsedColor {
  readonly base: string
  readonly alpha: number
}

/** 把一个数值限制在闭区间内。 */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

/** 把 0..1 的 alpha 转成两位十六进制；越界值直接报错，不静默裁剪。 */
function alphaByte(alpha: number): string {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new TypeError(`Alpha must be finite and between 0 and 1: ${alpha}`)
  }
  return Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')
}

/** 把 0..255 的 RGB 字节编码成小写六位 hex。 */
function rgbHex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue].map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, '0')).join('')}`
}

/** 解析十六进制颜色；3/4 位短写法按半字节展开，缺少 alpha 时视为不透明。 */
function parseHex(value: string): ParsedColor | null {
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

/** 解析无符号数值或百分比；返回换算后的数值与是否带百分号。 */
function parseNumericToken(
  token: string,
): { readonly value: number; readonly percent: boolean } | null {
  const match = /^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(%?)$/i.exec(token.trim())
  if (!match) return null
  return { value: Number(match[1]), percent: match[2] === '%' }
}

/** 解析 alpha：0..1 的数字或百分比，超出范围按 CSS 规则截到 0..1。 */
function parseAlpha(token: string): number | null {
  const parsed = parseNumericToken(token)
  if (!parsed || !Number.isFinite(parsed.value)) return null
  return clamp(parsed.percent ? parsed.value / 100 : parsed.value, 0, 1)
}

/** 拆出函数参数并以斜杠分隔的 alpha 与色彩通道，兼容逗号与空格写法。 */
function splitFunctionArguments(body: string): { channels: string[]; alpha?: string } | null {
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

/** 解析 rgb()/rgba() 的通道与 alpha，输出规范 hex 基色。 */
function parseRgb(body: string): ParsedColor | null {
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
    if (!parsed || !Number.isFinite(parsed.value)) return null
    rgb.push(parsed.percent ? (parsed.value / 100) * 255 : parsed.value)
  }
  const alpha = alphaText === undefined ? 1 : parseAlpha(alphaText)
  if (alpha === null) return null
  return { base: rgbHex(rgb[0]!, rgb[1]!, rgb[2]!), alpha }
}

/** 解析色相角度：无单位按度处理，也接受 deg/grad/rad/turn。 */
function parseHue(token: string): number | null {
  const match = /^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/i.exec(token.trim())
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

/** 解析 hsl()/hsla()，按标准公式转成 RGB 字节并保留 alpha。 */
function parseHsl(body: string): ParsedColor | null {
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

/** 解析颜色并拆出不透明基色与已有 alpha；不支持的写法直接报错。 */
function parsed(value: string): ParsedColor {
  const trimmed = value.trim()
  const color = parseScriptColor(trimmed)
  if (color.kind === 'alias') {
    return {
      base: `@${color.alias}`,
      alpha: color.alpha ? Number.parseInt(color.alpha, 16) / 255 : 1,
    }
  }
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
  throw new TypeError(`Unsupported drawing color: ${value}`)
}

/**
 * 返回指定 alpha 的颜色；脚本别名、hex、rgb()/rgba()、hsl()/hsla() 与 CSS 命名颜色都支持。
 *
 * @param color 原颜色值
 * @param alpha 目标透明度，0..1；覆盖原颜色自带的 alpha
 * @returns 带两位 alpha 的规范颜色值
 */
export function withAlpha(color: string, alpha: number): string {
  const { base } = parsed(color)
  return `${base}${alphaByte(alpha)}`
}

/**
 * 在颜色已有 alpha 上再乘一个系数；用于旧文档填充透明度的迁移。
 *
 * @param color 原颜色值
 * @param factor 透明度乘数，结果必须落在 0..1
 * @returns 带两位 alpha 的规范颜色值
 */
export function multiplyAlpha(color: string, factor: number): string {
  const { base, alpha } = parsed(color)
  return `${base}${alphaByte(alpha * factor)}`
}
