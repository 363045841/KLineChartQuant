/**
 * 足迹状态：能力、档位、需求与渲染投影的唯一推导源。
 *
 * 档位宽度是一次拟合后固定的显式状态：只有品种、周期、tickSize 或分行参数变化时才重算，
 * 新 K 线只增加需求，不会改变序列身份或清空旧桶。副作用在 FootprintController。
 */

import { projectFootprint } from '@/components/footprint/impl/buildFootprint.js'
import { resolveRowTicks } from '@/components/footprint/impl/resolveRowTicks.js'
import {
  FOOTPRINT_DEFAULT_PARAMS,
  FOOTPRINT_SHAPE,
  FOOTPRINT_TEXT_MODES,
  type FootprintParams,
  type FootprintRenderState,
  type FootprintTextMode,
} from '@/components/footprint/types.js'
import type { FootprintRange, FootprintSnapshot } from '@/data/footprint/types.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { VisibleRange } from '@/engine/viewport/viewport.js'
import type { ChartSettings } from '@/foundation/config/chartSettings.js'
import {
  computed,
  createSignal,
  createSubState,
  effect,
  type ReadonlySignal,
} from '@/foundation/reactivity/signal.js'
import { periodMs } from '@/foundation/time/period.js'
import { type ChartDataView, ChartDataViewId } from '@/foundation/types/chartView.js'
import { formatDecimal, parseDecimal } from '@/foundation/utils/decimal.js'
import type { DataStateModule } from './dataState.js'

/** 足迹需求的四种明确状态；只有 active 才允许取数。 */
export type FootprintDemand =
  | { readonly kind: 'inactive' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'unsupported' }
  | {
      readonly kind: 'active'
      readonly spec: SymbolSpec
      readonly seriesKey: string
      readonly rowSize: string
      readonly ranges: ReadonlyArray<FootprintRange>
      /** 缓冲区最后一根可见 bar；控制器按当前时间决定它是实时还是已收盘。 */
      readonly tail: FootprintRange | null
      readonly periodMs: number
    }

const INACTIVE: FootprintDemand = Object.freeze({ kind: 'inactive' })
const PENDING: FootprintDemand = Object.freeze({ kind: 'pending' })
const UNSUPPORTED: FootprintDemand = Object.freeze({ kind: 'unsupported' })

/** 一次拟合的结果；key 不匹配说明档位尚未对当前品种/参数生效。 */
interface FittedRowSize {
  readonly key: string
  readonly rowSize: string
}

/** 空快照必须是新实例，避免不同序列共享同一个可变 Map。 */
function emptySnapshot(): FootprintSnapshot {
  return { revision: 0, bars: new Map() }
}

/** 设置到计算参数的唯一映射；默认值只来自 FOOTPRINT_DEFAULT_PARAMS。 */
function resolveOptions(settings: ChartSettings): {
  params: FootprintParams
  textMode: FootprintTextMode
} {
  return {
    params: {
      rowMode: settings.footprintRowMode ?? FOOTPRINT_DEFAULT_PARAMS.rowMode,
      rowPeriod: settings.footprintRowPeriod ?? FOOTPRINT_DEFAULT_PARAMS.rowPeriod,
      targetRows: settings.footprintTargetRows ?? FOOTPRINT_DEFAULT_PARAMS.targetRows,
      ticksPerRow: settings.footprintTicksPerRow ?? FOOTPRINT_DEFAULT_PARAMS.ticksPerRow,
      imbalanceRatio: settings.footprintImbalanceRatio ?? FOOTPRINT_DEFAULT_PARAMS.imbalanceRatio,
      metric: settings.footprintMetric ?? FOOTPRINT_DEFAULT_PARAMS.metric,
    },
    textMode: settings.footprintTextMode ?? FOOTPRINT_TEXT_MODES.BidAsk,
  }
}

/** 档位宽度必须是 tickSize 的整数倍；用十进制整数运算避免浮点误差。 */
function rowSizeOf(rowTicks: number, tickSize: number): string {
  const tick = parseDecimal(String(tickSize))
  return formatDecimal(tick.units * BigInt(rowTicks), tick.scale)
}

/** 创建足迹状态；所有推导只读输入信号，副作用由控制器执行。 */
export function createFootprintState(deps: {
  readonly data: DataStateModule
  readonly settings$: ReadonlySignal<ChartSettings>
  readonly dataView$: ReadonlySignal<ChartDataView>
  readonly visibleRange$: ReadonlySignal<VisibleRange | null>
}) {
  const { signals, readonly } = createSubState({ snapshot: emptySnapshot() })
  /** 已拟合档位；换品种/周期/参数后才允许重新拟合。 */
  const fitted = createSignal<FittedRowSize | null>(null)

  /** 当前活动 Buffer 的品种；非 K 线视图没有足迹品种。 */
  const instrument = computed(() => {
    const buffer = deps.data.readonly.activeBuffer()
    return buffer.kind === 'bars' ? buffer.instrument : null
  })
  /** 无就绪品种时能力未知，不禁用；只有明确不支持原始成交的品种才置灰。 */
  const supported = computed(() => {
    const current = instrument()
    return current === null || current.capabilities.footprint?.history === true
  })
  /** 用户选择足迹形态且处于 K 线视图。 */
  const selected = computed(
    () =>
      deps.dataView$() === ChartDataViewId.KLine && deps.settings$().klineShape === FOOTPRINT_SHAPE,
  )
  const enabled = computed(() => selected() && supported())
  const options = computed(() => resolveOptions(deps.settings$()))

  /** 档位拟合身份：只有这些输入变化时才重新拟合行高。 */
  const fitKey = computed<string | null>(() => {
    const buffer = deps.data.readonly.activeBuffer()
    if (buffer.kind !== 'bars') return null
    const tickSize = buffer.instrument.tickSize
    if (tickSize === undefined || !Number.isFinite(tickSize) || tickSize <= 0) return null
    const params = options().params
    return JSON.stringify([
      buffer.instrument.source,
      buffer.instrument.id,
      buffer.selection.period,
      buffer.selection.adjustment,
      tickSize,
      params.rowMode,
      params.rowPeriod,
      params.targetRows,
      params.ticksPerRow,
    ])
  })

  /** 当前生效档位；拟合身份不匹配时为空，避免用旧档位为新品种取数。 */
  const rowSize = computed<string | null>(() => {
    const current = fitted()
    return current !== null && current.key === fitKey() ? current.rowSize : null
  })

  /** 唯一的取数需求：可见 bar 升序区间 + 最后一根 tail 候选；时间判断在控制器。 */
  const demand = computed<FootprintDemand>(() => {
    if (!selected()) return INACTIVE
    if (!supported()) return UNSUPPORTED
    const buffer = deps.data.readonly.activeBuffer()
    if (buffer.kind !== 'bars' || buffer.instrument === null) return PENDING
    const tickSize = buffer.instrument.tickSize
    if (tickSize === undefined || !Number.isFinite(tickSize) || tickSize <= 0) return UNSUPPORTED
    const size = rowSize()
    if (size === null) return PENDING

    const step = periodMs(buffer.selection.period)
    const visible = deps.visibleRange$()
    if (!visible) return INACTIVE
    const start = Math.max(0, visible.start)
    const end = Math.min(visible.end, buffer.data.length)
    const ranges: FootprintRange[] = []
    let tail: FootprintRange | null = null
    for (let index = start; index < end; index++) {
      const bar = buffer.data[index]
      if (bar === undefined) continue
      const next = buffer.data[index + 1]
      // 未知周期没有结束边界，用无穷表示“仍可能实时”；控制器取 now 作为刷新上界。
      const barEnd = next?.timestamp ?? (step > 0 ? bar.timestamp + step : Number.POSITIVE_INFINITY)
      if (barEnd <= bar.timestamp) continue
      const range = { from: bar.timestamp, to: barEnd }
      ranges.push(range)
      if (index === buffer.data.length - 1) tail = range
    }
    return {
      kind: 'active',
      spec: {
        instrument: buffer.instrument,
        period: buffer.selection.period,
        adjust: buffer.selection.adjustment,
      },
      seriesKey: `${buffer.instrument.source}:${buffer.instrument.id}:${buffer.selection.period}:${buffer.selection.adjustment}:${tickSize}:${size}`,
      rowSize: size,
      ranges,
      tail,
      periodMs: step,
    }
  })

  /** 渲染投影；快照或参数变化时重算，输入不变时由 computed 缓存。 */
  const renderState = computed<FootprintRenderState | null>(() => {
    const current = demand()
    if (current.kind !== 'active') return null
    const buffer = deps.data.readonly.activeBuffer()
    if (buffer.kind !== 'bars') return null
    const resolved = options()
    return projectFootprint({
      data: buffer.data,
      snapshot: readonly.snapshot(),
      rowSize: current.rowSize,
      metric: resolved.params.metric,
      textMode: resolved.textMode,
      imbalanceRatio: resolved.params.imbalanceRatio,
    })
  })

  /**
   * 拟合副作用：只在足迹模式下、且拟合身份变化时写入一次档位。
   *
   * 必须读取活动 Buffer：数据从空到就绪时拟合身份不变，只有数据信号变化才能触发首次拟合。
   */
  const disposeFit = effect(() => {
    const buffer = deps.data.readonly.activeBuffer()
    if (!selected()) return
    const key = fitKey()
    if (key === null) {
      if (fitted.peek() !== null) fitted.set(null)
      return
    }
    const current = fitted.peek()
    if (current !== null && current.key === key) return
    if (buffer.kind !== 'bars' || buffer.data.length === 0) return
    const tickSize = buffer.instrument.tickSize
    if (tickSize === undefined) return
    try {
      const size = rowSizeOf(resolveRowTicks(buffer.data, options().params, tickSize), tickSize)
      fitted.set({ key, rowSize: size })
    } catch {
      // 参数暂时非法时不产生需求；设置修正后拟合身份变化会自动重试。
      if (fitted.peek() !== null) fitted.set(null)
    }
  })

  return {
    readonly: { supported, enabled, rowSize, demand, renderState },
    actions: {
      /** 控制器提交数据层快照；它是唯一写入点。 */
      setSnapshot(value: FootprintSnapshot): void {
        if (readonly.snapshot.peek() === value) return
        signals.snapshot.set(value)
      },
    },
    dispose(): void {
      disposeFit()
      signals.snapshot.set(emptySnapshot())
    },
  }
}

export type FootprintStateModule = ReturnType<typeof createFootprintState>
