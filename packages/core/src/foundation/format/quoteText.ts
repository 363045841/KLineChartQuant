/**
 * 行情文本格式化：价格、涨跌与成交量的唯一书写入口。
 *
 * 只做纯文本转换，不依赖渲染或图例契约；图例与警报消息共用同一份规则。
 */

/** 价格小数位上限：超过最小变动价位所需的位数没有意义。 */
const MAX_PRICE_DECIMALS = 8

/**
 * 价格展示位数：由品种最小变动价位推导。
 *
 * tickSize 缺失或无效时沿用两位小数的历史口径，没有该字段的数据源行为不变。
 */
export function priceDecimals(tickSize: number | undefined): number {
  if (tickSize === undefined || !Number.isFinite(tickSize) || tickSize <= 0) return 2
  return Math.min(MAX_PRICE_DECIMALS, Math.max(0, Math.ceil(-Math.log10(tickSize))))
}

/** 价格按品种精度展示；缺省两位小数。 */
export function formatPriceText(value: number, decimals = 2): string {
  return value.toFixed(decimals)
}

/** 价格差正数补 + 号；缺省两位小数，百分比仍由调用方按两位展示。 */
export function formatSignedText(value: number, decimals = 2): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(decimals)}`
}

/** 成交量/成交额按中文 “万/亿” 缩写，保留两位小数。 */
export function formatQuantityText(value: number): string {
  if (value >= 1e8) return (value / 1e8).toFixed(2) + '亿'
  if (value >= 1e4) return (value / 1e4).toFixed(2) + '万'
  return value.toFixed(2)
}

/** 一段毫秒跨度的人类可读时长；测量框与位置工具共用。 */
export function formatDurationText(ms: number): string {
  const absolute = Math.abs(ms)
  if (!Number.isFinite(absolute)) return '0分'
  if (absolute === 0) return '0分'
  const totalMinutes = Math.round(absolute / 60_000)
  if (totalMinutes === 0) return `${Math.max(1, Math.round(absolute / 1_000))}秒`
  const days = Math.floor(totalMinutes / 1_440)
  const hours = Math.floor((totalMinutes % 1_440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `${days}天${hours > 0 ? ` ${hours}小时` : ''}`
  if (hours > 0) return `${hours}小时${minutes > 0 ? ` ${minutes}分` : ''}`
  return `${minutes}分`
}
