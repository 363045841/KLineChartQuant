/** 脚本请求周期校验：解析与粗细比较统一走 plot-contracts 周期契约。 */
import {
  compareKLinePeriod,
  parseKLinePeriod,
  type KLinePeriod,
} from '@363045841yyt/klinechart-plot-contracts'

/**
 * security 只接受同周期或更高周期；低周期走 lower_tf。
 *
 * @param target 目标周期
 * @param primary 主图周期
 */
export function assertSecurityPeriod(target: KLinePeriod, primary: KLinePeriod): void {
  if (compareKLinePeriod(target, primary) < 0) {
    throw new TypeError('request.security 暂不支持低于主图的周期')
  }
}

/**
 * 校验并返回规范周期标识。
 *
 * @param value 脚本传入的目标周期
 * @returns 规范周期
 */
export function requestPeriod(value: string): KLinePeriod {
  return parseKLinePeriod(value).period
}
