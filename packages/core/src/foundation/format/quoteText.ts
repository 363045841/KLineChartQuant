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
