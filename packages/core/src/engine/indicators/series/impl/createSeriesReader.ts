/**
 * 无图表指标读取器：租一份 K 线、等待首屏历史、提交计算并投影。
 *
 * 不持有缓存、不建立第二套取数链路：行情来自共享 `MarketDataService`，
 * 计算来自共享 `CalculationHub`，与图表和警报使用同一份结果。
 */
import { seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import { resolveBarsSelection } from '@/data/service/index.js'
import type { MarketRuntime } from '@/engine/runtime/index.js'
import {
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  INDICATOR_SERIES_ERROR_CODES,
  KLineChartError,
} from '@/errors.js'
import { createIndicatorCalculationRequest } from '../../calculationRequest.js'
import { projectIndicatorSeriesView } from '../../projection/impl/seriesView.js'
import { submitIndicatorRead } from '../../submitIndicatorRead.js'
import {
  INDICATOR_READ_DEFAULT_BARS,
  INDICATOR_READ_DEFAULT_LIMIT,
  type IndicatorSeriesReader,
  type IndicatorSeriesReadRequest,
  type IndicatorSeriesReadResult,
} from '../types.js'

/** 读取器只依赖共享运行时；行情、定义与计算都由它持有。 */
export interface IndicatorSeriesReaderOptions {
  readonly runtime: MarketRuntime
}

/** 创建无图表指标读取器；生命周期随共享运行时。 */
export function createIndicatorSeriesReader(
  options: IndicatorSeriesReaderOptions,
): IndicatorSeriesReader {
  const { runtime } = options

  /** 读取一次指标序列；失败一律抛出，不返回半份结果。 */
  async function read(
    request: IndicatorSeriesReadRequest,
    signal: AbortSignal,
  ): Promise<IndicatorSeriesReadResult> {
    signal.throwIfAborted()
    const bars = request.bars ?? INDICATOR_READ_DEFAULT_BARS
    const limit = request.limit ?? INDICATOR_READ_DEFAULT_LIMIT
    if (!Number.isInteger(bars) || bars < 1) {
      throw new TypeError('bars must be a positive integer')
    }
    if (!Number.isInteger(limit) || limit < 1) {
      throw new TypeError('limit must be a positive integer')
    }

    // 聚合口径取源声明：与图表、警报看到同一套 K 线边界。
    const aggregation = runtime.data.defaultAggregation(
      request.spec.instrument.source,
      request.spec.instrument.marketModelId,
    )
    // resolveBarsSelection 同时校验周期与复权，并给出与计算中枢一致的行情身份。
    const selection = resolveBarsSelection(request.spec, aggregation)
    const feed = seriesSelectionKey(selection)

    await runtime.definitions.load([request.definitionId])
    const metadata = runtime.definitions.getDefinition(request.definitionId)
    if (!metadata?.runtime) {
      throw new KLineChartError(
        INDICATOR_SERIES_ERROR_CODES.INDICATOR_NOT_REGISTERED,
        `Unknown indicator '${request.definitionId}'. Load or register it before reading its series.`,
      )
    }

    const lease = runtime.data.bars(request.spec, {
      aggregation,
      initialBars: bars,
      // 一次性读取不建立实时连接；历史页仍由共享缓存提供。
      deferLive: true,
    })
    try {
      await lease.initialHistory
      if (lease.getRawData().length === 0) {
        // 首屏失败写入 lastError；没有数据时它才是本次读取的失败原因。
        const failure = lease.lastError.peek()
        if (failure !== null) throw new KLineChartError(ERROR_CODES.FETCH_FAILED, failure)
        throw new KLineChartError(
          INDICATOR_SERIES_ERROR_CODES.NO_DATA,
          `No market data for '${request.spec.instrument.symbol}'.`,
        )
      }
      const timezone = lease.timezone
      if (timezone === null) {
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_STATE,
          'Market data page did not provide a timezone.',
        )
      }
      if (runtime.calculation.readDataRevision(feed) === undefined) {
        throw new KLineChartError(
          INDICATOR_SERIES_ERROR_CODES.NO_DATA,
          'The market series was not published to the calculation hub.',
        )
      }

      const calculationRequest = createIndicatorCalculationRequest(
        metadata.name,
        metadata.runtime,
        request.inputs,
      )
      const result = await submitIndicatorRead(
        runtime.calculation,
        feed,
        calculationRequest,
        metadata.displayName,
        signal,
      )
      return {
        instrument: lease.instrument,
        period: selection.period,
        timezone,
        dataRevision: result.dataRevision,
        view: projectIndicatorSeriesView({
          result,
          limit,
          period: selection.period,
          timezone,
        }),
      }
    } finally {
      lease.dispose()
    }
  }

  return { read }
}
