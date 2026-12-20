/**
 * 警报消息模板：占位符目录、取值与渲染。
 *
 * 纯函数：同一份模板与取值只产出同一段文本。未知占位符原样保留，
 * 与脚本消息里手写的 `{{...}}` 不冲突。
 */
import { formatPriceText, formatQuantityText, formatSignedText } from '@/foundation/format/quoteText.js'

/** 模板可用的占位符 id；新增占位符必须同时补取值。 */
export const ALERT_TEMPLATE_TOKEN_IDS = [
  'ticker',
  'exchange',
  'interval',
  'name',
  'open',
  'high',
  'low',
  'close',
  'volume',
  'time',
  'timenow',
  'condition',
  'level',
  'message',
] as const

export type AlertTemplateToken = (typeof ALERT_TEMPLATE_TOKEN_IDS)[number]

/** 触发 bar 的行情快照；实时帧是当前未完成 bar。 */
export interface AlertTemplateBar {
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
  readonly volume: number
}

/** 渲染模板所需的全部取值；可选字段缺失时占位符保持原样。 */
export interface AlertTemplateInput {
  readonly ticker: string
  readonly exchange: string
  readonly interval: string
  readonly name: string
  /** 脚本产生的原始事件文案。 */
  readonly message: string
  readonly bar: AlertTemplateBar
  readonly barTime: number
  /** 墙钟触发时间。 */
  readonly firedAt: number
  readonly condition?: string
  readonly level?: number
  /** 价格小数位；跟随品种最小变动价位，缺省两位。 */
  readonly priceDecimals?: number
}

export type AlertTemplateValues = ReadonlyMap<string, string>

/** 本地时间 `YYYY-MM-DD HH:mm:ss`；与通知卡片使用同一展示口径。 */
function formatLocalDateTime(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/**
 * 把一次触发整理成占位符取值表。
 *
 * @param input 规则、事件与时间快照
 * @returns 已格式化的 token → 文本
 */
export function createAlertTemplateValues(input: AlertTemplateInput): AlertTemplateValues {
  const values = new Map<string, string>([
    ['ticker', input.ticker],
    ['exchange', input.exchange],
    ['interval', input.interval],
    ['name', input.name],
    ['message', input.message],
    ['open', formatPriceText(input.bar.open, input.priceDecimals)],
    ['high', formatPriceText(input.bar.high, input.priceDecimals)],
    ['low', formatPriceText(input.bar.low, input.priceDecimals)],
    ['close', formatPriceText(input.bar.close, input.priceDecimals)],
    ['volume', formatQuantityText(input.bar.volume)],
    ['time', formatLocalDateTime(input.barTime)],
    ['timenow', formatLocalDateTime(input.firedAt)],
  ])
  if (input.condition !== undefined) values.set('condition', input.condition)
  if (input.level !== undefined)
    values.set('level', formatPriceText(input.level, input.priceDecimals))
  return values
}

/**
 * 渲染警报模板。
 *
 * @param template 规则里的消息模板
 * @param values 当前触发的占位符取值
 * @returns 渲染后的文本；未知占位符保持 `{{token}}`
 */
export function renderAlertTemplate(template: string, values: AlertTemplateValues): string {
  return template.replace(
    /\{\{([^{}]+)\}\}/g,
    (placeholder, token: string) => values.get(token) ?? placeholder,
  )
}
