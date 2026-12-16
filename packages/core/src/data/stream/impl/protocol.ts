/** v2 流协议：URL 组装与帧解析。任何不符合契约的帧都视为协议错误，不做猜测。 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { isStreamFrame } from '../../provider/protocol/generated.js'
import { V2_ENDPOINTS } from '../../provider/protocol/types.js'
import type {
  StreamChannel,
  StreamFrame,
  StreamRequest,
  StreamSubscriptionRequest,
} from '../types.js'

/** 通道对应的端点路径段；两个通道都挂在 sources/:source 下。 */
const CHANNEL_PATHS = {
  bars: 'stream',
  quotes: 'quotes',
} as const satisfies Record<StreamChannel, string>

/**
 * 解析一帧；字段形状与帧类型完全由 Schema 生成的守卫判定。
 *
 * @param value - `data:` 解析后的原始载荷
 * @returns 通过校验的强类型帧
 * @throws 不符合协议帧联合时抛出 TypeError
 */
export function parseStreamFrame(value: unknown): StreamFrame {
  if (!isStreamFrame(value)) throw new TypeError('Invalid v2 stream frame')
  return value
}

/**
 * 组装批量订阅 URL；品种身份一律用 instrumentId。
 *
 * @param request - 订阅集合与序列参数
 * @param baseUrl - 数据源生效地址
 * @returns 完整的 SSE 地址
 * @throws 缺少品种或 bars 通道缺少序列参数
 */
export function buildStreamUrl(request: StreamRequest, baseUrl: string): string {
  if (request.instrumentIds.length === 0)
    throw new KLineChartError(
      GENERIC_ERROR_CODES.INVALID_PARAM,
      'Stream connection requires instruments',
    )
  const params = new URLSearchParams({ instruments: request.instrumentIds.join(',') })
  if (request.channel === 'bars') {
    if (request.period === undefined || request.adjustment === undefined)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_PARAM,
        'Bars stream requires period and adjustment',
      )
    params.set('period', request.period)
    params.set('adjustment', request.adjustment)
    if (request.aggregation !== undefined) params.set('aggregation', request.aggregation)
  }
  const source = encodeURIComponent(request.source)
  return `${baseUrl}${V2_ENDPOINTS.sources}/${source}/${CHANNEL_PATHS[request.channel]}?${params.toString()}`
}

/**
 * 校验订阅身份：K 线必须带齐序列参数，报价忽略序列参数。
 *
 * @param request - 逻辑订阅
 * @throws 身份或序列参数不完整
 */
export function assertSubscription(request: StreamSubscriptionRequest): void {
  if (!request.source || !request.instrumentId)
    throw new KLineChartError(
      GENERIC_ERROR_CODES.INVALID_PARAM,
      'Stream subscription requires source and instrumentId',
    )
  if (request.channel === 'quotes') return
  if (
    request.period === undefined ||
    request.adjustment === undefined ||
    request.aggregation === undefined
  )
    throw new KLineChartError(
      GENERIC_ERROR_CODES.INVALID_PARAM,
      'Bars subscription requires period, adjustment and aggregation',
    )
}
