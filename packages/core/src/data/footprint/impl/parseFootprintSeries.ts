/**
 * 足迹响应解析：把不可信的 wire JSON 收口为领域模型。
 *
 * 只保留前端实际消费的字段；后端额外返回的 applied / volumeUnit / bar.from / bar.to
 * 不进入契约，避免出现无人消费却需要维护的字段。
 */
import { ERROR_CODES, KLineChartError } from '@/errors.js'
import type { FootprintBar, FootprintCell, FootprintSeries } from '../types.js'

/** 对象守卫；数组与 null 都不算协议对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** 统一抛出协议错误，避免调用方把坏响应误当成空数据。 */
function protocolError(message: string): never {
  throw new KLineChartError(ERROR_CODES.FETCH_FAILED, message)
}

/** 必填字符串字段；空串同样视为协议错误。 */
function readString(source: Record<string, unknown>, key: string, message: string): string {
  const value = source[key]
  if (typeof value !== 'string' || value === '') protocolError(message)
  return value
}

/** 必填安全整数字段。 */
function readSafeInteger(source: Record<string, unknown>, key: string, message: string): number {
  const value = source[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) protocolError(message)
  return value
}

/** 单个档位；tier 保持 wire 字符串，保证协议与领域模型只有一份形状。 */
function parseCell(value: unknown): FootprintCell {
  if (!isRecord(value)) protocolError('足迹档位不符合协议')
  const tier = readString(value, 'tier', '足迹档位不符合协议')
  if (!Number.isSafeInteger(Number(tier))) protocolError('足迹档位不符合协议')
  return {
    tier,
    price: readString(value, 'price', '足迹档位不符合协议'),
    bid: readString(value, 'bid', '足迹档位不符合协议'),
    ask: readString(value, 'ask', '足迹档位不符合协议'),
    bidTurnover: readString(value, 'bidTurnover', '足迹档位不符合协议'),
    askTurnover: readString(value, 'askTurnover', '足迹档位不符合协议'),
  }
}

/** 单根 bar；cells 必须是数组，元素逐项校验。 */
function parseBar(value: unknown): FootprintBar {
  if (!isRecord(value) || !Array.isArray(value.cells)) protocolError('足迹 bar 不符合协议')
  return {
    timestamp: readSafeInteger(value, 'timestamp', '足迹 bar 不符合协议'),
    cells: value.cells.map(parseCell),
  }
}

/** 一次区间查询的完整响应。 */
export function parseFootprintSeries(value: unknown, rowSize: string): FootprintSeries {
  if (!isRecord(value) || !Array.isArray(value.bars)) protocolError('足迹响应不符合协议')
  if (typeof rowSize !== 'string' || rowSize === '') protocolError('足迹 rowSize 不符合协议')
  return {
    rowSize,
    bars: value.bars.map(parseBar),
  }
}
