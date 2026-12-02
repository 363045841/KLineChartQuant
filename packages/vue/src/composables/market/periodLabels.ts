/**
 * 标准周期的展示文案。
 *
 * 只是前端显示映射：类型、存储与协议仍然使用 `KLinePeriod` 的原始值（`1` / `D` / `240` 等），
 * 这里不产生第二套周期类型，也不参与任何计算或请求。
 */
import {
  isKLinePeriod,
  type KLinePeriod,
} from '@363045841yyt/klinechart-core/market-data'

/** 周期值 → 展示文案；键集合必须覆盖 `KLINE_PERIODS`。 */
const PERIOD_LABELS: Readonly<Record<KLinePeriod, string>> = {
  '1': '1 分钟',
  '5': '5 分钟',
  '15': '15 分钟',
  '30': '30 分钟',
  '60': '1 小时',
  '240': '4 小时',
  D: '1 日',
  W: '1 周',
  M: '1 月',
  '3M': '3 月',
  '12M': '12 月',
}

/**
 * 把标准周期映射成前端展示文案；未知值（如分时标识）原样返回。
 *
 * @param period 周期原始值
 * @returns 展示文案
 */
export function formatKLinePeriod(period: string): string {
  return isKLinePeriod(period) ? PERIOD_LABELS[period] : period
}
