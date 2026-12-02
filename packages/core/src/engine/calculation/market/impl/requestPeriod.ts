/** 脚本请求周期校验；脚本与宿主共用同一套周期值，不需要别名。 */
import { isKLinePeriod, KLINE_PERIODS, type KLinePeriod } from '@/data/provider/types.js'

/** security 只接受同周期或更高周期；低周期走 lower_tf。 */
export function assertSecurityPeriod(target: KLinePeriod, primary: KLinePeriod): void {
  if (KLINE_PERIODS.indexOf(target) < KLINE_PERIODS.indexOf(primary)) {
    throw new TypeError('request.security 暂不支持低于主图的周期')
  }
}

/**
 * 校验并返回标准周期；只接受宿主的周期值。
 *
 * @param value 脚本传入的目标周期
 * @returns 与宿主 `KLinePeriod` 相同的值
 */
export function requestPeriod(value: string): KLinePeriod {
  if (isKLinePeriod(value)) return value
  throw new TypeError(`不支持的 Request 周期：${value}`)
}
