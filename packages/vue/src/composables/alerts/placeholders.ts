/** 警报消息占位符：id 集合来自 core，展示文案只在这里维护。 */
import { ALERT_TEMPLATE_TOKEN_IDS, type AlertTemplateToken } from '@363045841yyt/klinechart-core'

/** 每个占位符在菜单里的说明。 */
const DESCRIPTIONS: Readonly<Record<AlertTemplateToken, string>> = {
  ticker: '标的代码，不含交易所，例如 BTCUSDT',
  exchange: '交易所或数据源，例如 NASDAQ',
  interval: '规则使用的 K 线周期',
  name: '规则名称',
  open: '触发 K 线的开盘价',
  high: '触发 K 线的最高价',
  low: '触发 K 线的最低价',
  close: '触发时最新价',
  volume: '触发 K 线的成交量',
  time: '触发 K 线的时间',
  timenow: '警报触发的时间',
  condition: '触发条件文案',
  level: '触发价位（价格/涨跌条件）',
  message: '脚本产生的原始文案',
}

/** 一个可插入的占位符。 */
export interface AlertPlaceholder {
  readonly id: AlertTemplateToken
  readonly label: string
  readonly description: string
}

/**
 * 构造占位符清单。
 *
 * @param exclude 不适用于当前规则的占位符
 */
export function alertPlaceholders(
  exclude: readonly AlertTemplateToken[] = [],
): readonly AlertPlaceholder[] {
  return ALERT_TEMPLATE_TOKEN_IDS.filter((id) => !exclude.includes(id)).map((id) => ({
    id,
    label: `{{${id}}}`,
    description: DESCRIPTIONS[id],
  }))
}
