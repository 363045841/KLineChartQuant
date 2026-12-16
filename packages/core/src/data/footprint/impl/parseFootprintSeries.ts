/**
 * 足迹响应解析：把不可信的 wire JSON 收口为领域模型。
 *
 * 字段形状完全由 Schema 生成的运行时守卫校验；rowSize 来自请求参数，
 * 响应侧不重复回显。
 */
import { ERROR_CODES, KLineChartError } from '@/errors.js'
import { isFootprintData } from '../../provider/protocol/generated.js'
import type { FootprintSeries } from '../types.js'

/** 统一抛出协议错误，避免调用方把坏响应误当成空数据。 */
function protocolError(message: string): never {
  throw new KLineChartError(ERROR_CODES.FETCH_FAILED, message)
}

/** 一次区间查询的完整响应。 */
export function parseFootprintSeries(value: unknown, rowSize: string): FootprintSeries {
  if (typeof rowSize !== 'string' || rowSize === '') protocolError('足迹 rowSize 不符合协议')
  if (!isFootprintData(value)) protocolError('足迹响应不符合协议')
  return {
    rowSize,
    bars: value.bars,
  }
}
