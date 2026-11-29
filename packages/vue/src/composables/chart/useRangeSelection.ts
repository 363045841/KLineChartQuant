/** 区间选择状态、统计指标与 CSV 导出逻辑。 */
import { formatDateInTimeZone, formatDateTimeInTimeZone } from '@363045841yyt/klinechart-core'
import type { ChartController, KLineData } from '@363045841yyt/klinechart-core/controllers'
import type { MarketDataContext } from '@363045841yyt/klinechart-core/market-data'
import {
  isKLineAdjustment,
  isKLinePeriod,
  KLineAdjustment,
  KLinePeriod,
  ORIGINAL_BAR_AGGREGATION,
  SourceRouter,
} from '@363045841yyt/klinechart-core/market-data'
import { type ComputedRef, computed, type Ref, ref, watch } from 'vue'
import type { Bounds } from '../../tools/calcRangeOverlayPixel.js'
import { calcRangeOverlayPixel } from '../../tools/calcRangeOverlayPixel.js'
import { findNearestKLineIndex } from '../../tools/getKLineIndexByTimestamp.js'
import { useControllerSignal } from './useControllerSignal.js'

/** 根据区间首尾收盘价计算收益率，无法形成有效比率时返回 null。 */
export function calculateRangeReturnRate(startClose: number, endClose: number): number | null {
  if (!Number.isFinite(startClose) || !Number.isFinite(endClose) || startClose === 0) return null
  return ((endClose - startClose) / startClose) * 100
}

/** 图表时区来自当前序列；未加载数据时为 null，调用方据此跳过日期文本。 */
function chartTimeZone(controller: ChartController | null): string | null {
  return controller?.agent.context.peek()?.timezone ?? null
}

/** 日期文本只由时间戳与序列时区生成，不读取任何按日缓存字段。 */
function fmtDate(item: KLineData | undefined, timezone: string | null): string {
  if (!item || timezone === null) return '?'
  return formatDateInTimeZone(item.timestamp, timezone)
}

/** 文件名用的紧凑日期。 */
function toCompactDate(timestamp: number, timezone: string): string {
  return formatDateInTimeZone(timestamp, timezone).replaceAll('-', '')
}

function normalizeDateInput(input: string): string | null {
  const parts = input.trim().split(/[-/]/)
  if (parts.length !== 3) return null
  const y = parts[0]!.padStart(4, '0')
  const m = parts[1]!.padStart(2, '0')
  const d = parts[2]!.padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function parseDateToTimestamp(input: string): number | null {
  const normalized = normalizeDateInput(input)
  if (!normalized) return null
  const d = new Date(normalized)
  return isNaN(d.getTime()) ? null : d.getTime()
}

export function useRangeSelection(options: {
  controller: Ref<ChartController | null>
  isRangeSelectMode: Ref<boolean>
  containerRef: Ref<HTMLElement | null>
  data: Readonly<Ref<ReadonlyArray<KLineData>>>
  batchSymbols: Ref<string[]>
  marketDataContext: MarketDataContext
}) {
  const { controller, isRangeSelectMode, containerRef, data, batchSymbols, marketDataContext } =
    options
  // 路由绑定宿主注入的注册表，避免绕开自定义 marketDataContext 去查全局源。
  const router = new SourceRouter(marketDataContext.registry)

  const customStartDate = ref('')
  const customEndDate = ref('')
  const resizeSide = ref<'left' | 'right' | null>(null)
  const exportingProgress = ref<{ current: number; total: number; label: string } | null>(null)

  const rangeSelection = useControllerSignal(
    controller,
    (chart) => chart.rangeSelection,
    () => ({ startTimestamp: null, endTimestamp: null, isDragging: false }),
  )

  const isRangeSelectActive = computed(() => isRangeSelectMode.value)

  const rangeSelectionReady = computed(
    () =>
      rangeSelection.value.startTimestamp !== null && rangeSelection.value.endTimestamp !== null,
  )
  // 仅有选区时订阅上屏帧；不读取尚未绘制的实时缩放或滚动状态。
  const frameGeometry = useControllerSignal(
    controller,
    (chart) => (rangeSelectionReady.value ? chart.frameGeometry : undefined),
    () => null,
  )

  const rangeSelectionBounds: ComputedRef<Bounds | null> = computed(() => {
    const items = data.value
    const { startTimestamp, endTimestamp } = rangeSelection.value
    if (startTimestamp === null || endTimestamp === null || items.length === 0) return null

    const rawStart = findNearestKLineIndex(items, startTimestamp, 'left')
    const rawEnd = findNearestKLineIndex(items, endTimestamp, 'right')
    if (rawStart === null || rawEnd === null) return null

    return { start: Math.min(rawStart, rawEnd), end: Math.max(rawStart, rawEnd) }
  })

  const rangeSelectionStartLabel: ComputedRef<string> = computed(() => {
    const bounds = rangeSelectionBounds.value
    const data = controller.value?.getData() ?? []
    if (!bounds || data.length === 0) return ''
    return fmtDate(data[bounds.start], chartTimeZone(controller.value))
  })

  const rangeSelectionEndLabel: ComputedRef<string> = computed(() => {
    const bounds = rangeSelectionBounds.value
    const data = controller.value?.getData() ?? []
    if (!bounds || data.length === 0) return ''
    return fmtDate(data[bounds.end], chartTimeZone(controller.value))
  })

  const rangeSelectionCount = computed(() => {
    const bounds = rangeSelectionBounds.value
    if (!bounds) return 0
    return bounds.end - bounds.start + 1
  })

  /** 按时间正序计算区间首尾收盘价收益率，结果单位为百分比。 */
  const rangeSelectionReturnRate: ComputedRef<number | null> = computed(() => {
    const bounds = rangeSelectionBounds.value
    if (!bounds) return null

    const startClose = data.value[bounds.start]?.close
    const endClose = data.value[bounds.end]?.close
    if (startClose === undefined || endClose === undefined) return null
    return calculateRangeReturnRate(startClose, endClose)
  })

  const rangeSelectionOverlayStyle = computed(() => {
    const frame = frameGeometry.value
    if (!frame) return null
    const px = calcRangeOverlayPixel(rangeSelection.value, frame)
    if (!px) return null
    return {
      left: `${px.left}px`,
      width: `${px.width}px`,
      height: `${px.height}px`,
    }
  })

  function clearRangeSelection() {
    controller.value?.clearRangeSelection()
    customStartDate.value = ''
    customEndDate.value = ''
  }

  watch(customStartDate, (val) => {
    const data = controller.value?.getData() ?? []
    const targetTs = parseDateToTimestamp(val)
    if (targetTs === null || data.length === 0) return
    const selection = rangeSelection.value
    controller.value?.setRangeSelection(targetTs, selection.endTimestamp ?? targetTs)
    if (targetTs < data[0]!.timestamp) {
      void controller.value?.ensureCoverageFrom(targetTs).catch(() => {})
    }
  })

  watch(customEndDate, (val) => {
    const data = controller.value?.getData() ?? []
    const targetTs = parseDateToTimestamp(val)
    if (targetTs === null || data.length === 0) return
    const selection = rangeSelection.value
    controller.value?.setRangeSelection(selection.startTimestamp ?? targetTs, targetTs)
    if (targetTs < data[0]!.timestamp) {
      void controller.value?.ensureCoverageFrom(targetTs).catch(() => {})
    }
  })

  function getRangeSelectionIndex(e: PointerEvent, container: HTMLElement): number | null {
    const data = controller.value?.getData() ?? []
    if (data.length === 0) return null

    const rect = container.getBoundingClientRect()
    const rawIndex = controller.value?.getLogicalIndexAtX(e.clientX - rect.left)
    if (rawIndex === null || rawIndex === undefined) return null
    return Math.max(0, Math.min(rawIndex, data.length - 1))
  }

  function handleRangePointerDown(e: PointerEvent, container: HTMLElement): boolean {
    if (!isRangeSelectActive.value) return false
    if (
      rangeSelection.value.startTimestamp !== null &&
      rangeSelection.value.endTimestamp !== null &&
      !rangeSelection.value.isDragging
    ) {
      return false
    }
    const index = getRangeSelectionIndex(e, container)
    if (index === null) return true

    const data = controller.value?.getData() ?? []
    const ts = data[index]?.timestamp
    if (ts === undefined) return true

    controller.value?.startRangeSelection(ts)
    customStartDate.value = ''
    customEndDate.value = ''
    container.setPointerCapture?.(e.pointerId)
    e.preventDefault()
    return true
  }

  function handleRangePointerMove(e: PointerEvent, container: HTMLElement): boolean {
    if (!isRangeSelectActive.value || !rangeSelection.value.isDragging) return false
    const index = getRangeSelectionIndex(e, container)
    if (index !== null) {
      const data = controller.value?.getData() ?? []
      const ts = data[index]?.timestamp
      if (ts !== undefined) {
        controller.value?.updateRangeSelection(ts)
      }
    }
    e.preventDefault()
    return true
  }

  function handleRangePointerUp(e: PointerEvent, container: HTMLElement): boolean {
    if (!isRangeSelectActive.value || !rangeSelection.value.isDragging) return false
    const index = getRangeSelectionIndex(e, container)
    if (index !== null) {
      const data = controller.value?.getData() ?? []
      const ts = data[index]?.timestamp
      if (ts !== undefined) {
        controller.value?.finishRangeSelection(ts)
      } else {
        controller.value?.finishRangeSelection()
      }
    } else {
      controller.value?.finishRangeSelection()
    }
    container.releasePointerCapture?.(e.pointerId)
    e.preventDefault()
    return true
  }

  function onEdgePointerDown(side: 'left' | 'right', e: PointerEvent) {
    if (!isRangeSelectActive.value) return
    resizeSide.value = side
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }

  function onEdgePointerMove(e: PointerEvent) {
    if (
      !resizeSide.value ||
      rangeSelection.value.startTimestamp === null ||
      rangeSelection.value.endTimestamp === null
    )
      return
    const rect = containerRef.value?.getBoundingClientRect()
    if (!rect) return
    const data = controller.value?.getData() ?? []
    if (!data.length) return
    const rawIndex = controller.value?.getLogicalIndexAtX(e.clientX - rect.left)
    if (rawIndex === null || rawIndex === undefined) return
    const index = Math.max(0, Math.min(rawIndex, data.length - 1))
    const ts = data[index]?.timestamp
    if (ts === undefined) return

    if (resizeSide.value === 'left') {
      if (ts > rangeSelection.value.endTimestamp) {
        controller.value?.setRangeSelection(rangeSelection.value.endTimestamp, ts)
        resizeSide.value = 'right'
      } else {
        controller.value?.setRangeSelection(ts, rangeSelection.value.endTimestamp)
      }
    } else {
      if (ts < rangeSelection.value.startTimestamp) {
        controller.value?.setRangeSelection(ts, rangeSelection.value.startTimestamp)
        resizeSide.value = 'left'
      } else {
        controller.value?.setRangeSelection(rangeSelection.value.startTimestamp, ts)
      }
    }
  }

  function onEdgePointerUp(e: PointerEvent) {
    if (!resizeSide.value) return
    const el = e.currentTarget as HTMLElement
    el.releasePointerCapture?.(e.pointerId)
    resizeSide.value = null
  }

  const CSV_FIELDS: Array<keyof KLineData> = [
    'timestamp',
    'open',
    'high',
    'low',
    'close',
    'volume',
    'turnover',
    'turnoverRate',
    'amplitude',
    'changePercent',
    'changeAmount',
  ]

  function downloadCsv(
    items: ReadonlyArray<{
      readonly bar: KLineData
      readonly timezone: string
      readonly symbol: string
    }>,
    prefix: string,
    startTs: number,
    endTs: number,
    timezone: string,
  ) {
    const header = `symbol,time,${CSV_FIELDS.join(',')}`
    const rows = [
      header,
      ...items.map(({ bar, timezone: seriesTimeZone, symbol }) => {
        const timeStr = toCsvCell(formatDateTimeInTimeZone(bar.timestamp, seriesTimeZone))
        const code = toCsvCell(symbol)
        return `${code},${timeStr},${CSV_FIELDS.map((field) => toCsvCell(bar[field])).join(',')}`
      }),
    ]
    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${prefix}-${toCompactDate(startTs, timezone)}-${toCompactDate(endTs, timezone)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  async function exportRangeToCsv() {
    const bounds = rangeSelectionBounds.value
    const data = controller.value?.getData() ?? []
    if (!bounds || data.length === 0) return

    const timezone = chartTimeZone(controller.value)
    if (timezone === null) return
    const startTs = data[bounds.start]!.timestamp
    const endTs = data[bounds.end]!.timestamp
    const mainSymbol = controller.value?.symbols.peek()?.[0]?.instrument.symbol ?? 'unknown'
    const batchCodes = batchSymbols.value.filter((c) => c !== mainSymbol)
    const total = 1 + batchCodes.length
    const prefix =
      batchSymbols.value.length > 0 ? `batch${batchSymbols.value.length + 1}` : mainSymbol

    const allItems: Array<{ bar: KLineData; timezone: string; symbol: string }> = []

    exportingProgress.value = { current: 0, total, label: '正在准备主品种数据...' }

    // Main stock
    for (const bar of data.slice(bounds.start, bounds.end + 1)) {
      allItems.push({ bar, timezone, symbol: mainSymbol })
    }
    exportingProgress.value = { current: 1, total, label: '主品种数据已就绪' }

    if (batchCodes.length > 0) {
      const spec = controller.value?.symbols.peek()?.[0]
      const period =
        spec?.period !== undefined && isKLinePeriod(spec.period) ? spec.period : KLinePeriod.Daily
      const adjustment =
        spec?.adjust !== undefined && isKLineAdjustment(spec.adjust)
          ? spec.adjust
          : KLineAdjustment.None

      for (let i = 0; i < batchCodes.length; i++) {
        const code = batchCodes[i]!
        exportingProgress.value = { current: 1 + i, total, label: `正在获取 ${code}...` }
        try {
          const result = await router.bars({
            preferredSource: spec?.instrument.source,
            instrument: spec?.instrument,
            symbol: code,
            exchange: spec?.instrument.exchange,
            instrumentType: spec?.instrument.instrumentType,
            period,
            adjustment,
            barAggregation: ORIGINAL_BAR_AGGREGATION,
            limit: 500,
            beforeTimestamp: endTs + 86_400_000,
          })
          for (const bar of result.series.data) {
            if (bar.timestamp >= startTs && bar.timestamp <= endTs) {
              allItems.push({ bar, timezone: result.series.timezone, symbol: code })
            }
          }
        } catch {
          continue
        }
      }
    }

    exportingProgress.value = { current: total, total, label: '正在生成文件...' }
    downloadCsv(allItems, prefix, startTs, endTs, timezone)
    exportingProgress.value = { current: total, total, label: '导出完成' }
  }

  return {
    rangeSelection,
    customStartDate,
    customEndDate,
    isRangeSelectActive,
    rangeSelectionReady,
    rangeSelectionBounds,
    rangeSelectionCount,
    rangeSelectionReturnRate,
    rangeSelectionStartLabel,
    rangeSelectionEndLabel,
    rangeSelectionOverlayStyle,
    clearRangeSelection,
    handleRangePointerDown,
    handleRangePointerMove,
    handleRangePointerUp,
    exportRangeToCsv,
    exportingProgress,
    onEdgePointerDown,
    onEdgePointerMove,
    onEdgePointerUp,
  }
}
