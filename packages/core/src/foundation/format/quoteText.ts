/**
 * 行情文本格式化：价格、涨跌与成交量的唯一书写入口。
 *
 * 只做纯文本转换，不依赖渲染或图例契约；图例与警报消息共用同一份规则。
 */

/** 价格统一保留两位小数。 */
export function formatPriceText(value: number): string {
  return value.toFixed(2)
}

/** 涨跌额/涨跌幅正数补 + 号，其余按两位小数展示。 */
export function formatSignedText(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`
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
