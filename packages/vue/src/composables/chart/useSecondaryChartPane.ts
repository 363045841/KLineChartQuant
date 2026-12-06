/**
 * 分屏副窗格生命周期与联动 composable：
 * - 共享主图 MarketRuntime 连接池与行情缓存，默认启用 canvas 后端控制 WebGL 上下文开销；
 * - 协调品种联动、周期联动、可视时间范围联动及基于时间戳的十字线对齐。
 */
import {
  createChartController,
  findNearestVisibleTimestampIndex,
  formatLegendPrice,
  type KLineData,
  type MarketRuntime,
  type SymbolSpec,
} from '@363045841yyt/klinechart-core'
import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
import { bindChartInput } from '@363045841yyt/klinechart-core/input'
import { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import type { SymbolLogoInput } from '@vue-src/components/symbol/logo/types.js'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import type { CrosshairTimestampBroadcast } from '@vue-src/features/multi-chart/multiChartGrid.js'
import { computed, onBeforeUnmount, onMounted, type Ref, ref, shallowRef, watch } from 'vue'

/** 副窗格顶栏常驻的快捷周期切换项。 */
export const SECONDARY_QUICK_PERIODS: ReadonlyArray<{ value: KLinePeriod; label: string }> = [
  { value: KLinePeriod.Min5, label: '5m' },
  { value: KLinePeriod.Min15, label: '15m' },
  { value: KLinePeriod.Min60, label: '1H' },
  { value: KLinePeriod.Hour4, label: '4H' },
  { value: KLinePeriod.Daily, label: '1D' },
  { value: KLinePeriod.Weekly, label: '1W' },
]

/** 副窗格联动所需的输入属性。 */
export interface SecondaryChartPaneProps {
  readonly cellId: string
  readonly runtime: MarketRuntime
  readonly primarySpec: SymbolSpec | null
  readonly defaultPeriod: KLinePeriod
  readonly theme: 'light' | 'dark'
  readonly focused: boolean
  readonly maximized: boolean
  readonly syncSymbol: boolean
  readonly syncInterval: boolean
  readonly syncCrosshair: boolean
  readonly syncTimeRange: boolean
  readonly syncedRange: { from: number; to: number } | null
  readonly crosshairBroadcast: CrosshairTimestampBroadcast | null
}

/** 副窗格向主工作台上报的事件回调。 */
export interface SecondaryChartPaneCallbacks {
  onControllerReady(cellId: string, controller: ChartController | null): void
  onPeriodChange(period: KLinePeriod): void
  onCrosshairMove(cellId: string, timestamp: number | null): void
}

function isSupportedKLinePeriod(
  supported: ReadonlyArray<KLinePeriod>,
  candidate: string | undefined,
): candidate is KLinePeriod {
  return candidate !== undefined && supported.some((item) => item === candidate)
}

function toKLinePeriodOrFallback(
  candidate: string | undefined,
  fallback: KLinePeriod,
): KLinePeriod {
  const allPeriods: ReadonlyArray<KLinePeriod> = Object.values(KLinePeriod)
  return isSupportedKLinePeriod(allPeriods, candidate) ? candidate : fallback
}

/**
 * 挂载并管理单个分屏副窗格实例。
 */
export function useSecondaryChartPane(
  props: SecondaryChartPaneProps,
  domRefs: {
    stageHostRef: Readonly<Ref<HTMLElement | null>>
    containerRef: Readonly<Ref<HTMLDivElement | null>>
    canvasLayerRef: Readonly<Ref<HTMLDivElement | null>>
    xAxisCanvasRef: Readonly<Ref<HTMLCanvasElement | null>>
    rightAxisRef: Readonly<Ref<HTMLDivElement | null>>
  },
  callbacks: SecondaryChartPaneCallbacks,
) {
  const localController = shallowRef<ChartController | null>(null)
  const controllerSymbols = useControllerSignal(
    localController,
    (ctrl) => ctrl.symbols,
    () => [],
  )
  const localPeriod = ref<KLinePeriod>(props.defaultPeriod)
  const syncedCrosshairX = ref<number | null>(null)
  const syncedBarSummary = ref('')

  const effectiveRightAxis = useControllerSignal(
    localController,
    (ctrl) => ctrl.rightAxisEffectiveWidth,
    () => 68,
  )
  const rightAxisWidthPx = computed(() => Math.max(56, effectiveRightAxis.value))

  let frameGeometryCache: {
    centers: readonly number[]
    start: number
    bars: readonly KLineData[]
    timestamps: readonly number[]
  } | null = null
  let disposeInput: (() => void) | null = null
  const unsubs: Array<() => void> = []
  let disposed = false

  const activeSpec = computed<SymbolSpec | null>(
    () => controllerSymbols.value[0] ?? props.primarySpec ?? null,
  )
  const activeInstrument = computed(() => activeSpec.value?.instrument ?? null)
  const symbolCode = computed(() => activeInstrument.value?.symbol ?? '—')
  const symbolName = computed(() => activeInstrument.value?.name ?? '')
  const avatarSymbol = computed<SymbolLogoInput | null>(() => {
    const inst = activeInstrument.value
    if (!inst) return null
    return {
      symbol: inst.symbol,
      name: inst.name,
      exchange: inst.exchange,
      source: inst.source,
      instrumentType: inst.instrumentType,
      logoUrl: inst.logoUrl,
    }
  })
  const paneLabel = computed(() => `${symbolCode.value} ${localPeriod.value}`)

  function resolveCompatiblePeriod(base: SymbolSpec | null, desired: KLinePeriod): KLinePeriod {
    const supported = base?.instrument?.capabilities?.bars?.periods
    if (!supported || supported.length === 0 || supported.includes(desired)) {
      return desired
    }
    return supported[0] ?? KLinePeriod.Daily
  }

  function buildTargetSpec(base: SymbolSpec | null, period: KLinePeriod): SymbolSpec | null {
    if (!base) return null
    return {
      ...base,
      period: resolveCompatiblePeriod(base, period),
    }
  }

  async function applySpec(next: SymbolSpec | null): Promise<void> {
    const ctrl = localController.value
    if (!ctrl || !next) return
    localPeriod.value = toKLinePeriodOrFallback(next.period, localPeriod.value)
    await ctrl.setPrimaryMarket(next)
  }

  function selectPeriod(period: KLinePeriod): void {
    const base = activeSpec.value
    const nextSpec = buildTargetSpec(base, period)
    localPeriod.value = toKLinePeriodOrFallback(nextSpec?.period, period)
    void applySpec(nextSpec)
    callbacks.onPeriodChange(localPeriod.value)
  }

  function recomputeSyncedCrosshair(): void {
    const broadcast = props.crosshairBroadcast
    if (
      !props.syncCrosshair ||
      !broadcast ||
      broadcast.sourceCellId === props.cellId ||
      !frameGeometryCache ||
      frameGeometryCache.centers.length === 0
    ) {
      syncedCrosshairX.value = null
      syncedBarSummary.value = ''
      return
    }
    const { centers, start, bars, timestamps } = frameGeometryCache
    const bestVisibleIdx = findNearestVisibleTimestampIndex(
      timestamps,
      start,
      centers.length,
      broadcast.timestamp,
    )
    if (bestVisibleIdx < 0) {
      syncedCrosshairX.value = null
      syncedBarSummary.value = ''
      return
    }
    const matchedBar = bars[start + bestVisibleIdx]
    const center = centers[bestVisibleIdx]
    syncedCrosshairX.value = center !== undefined ? Math.round(center) : null
    syncedBarSummary.value = matchedBar ? formatLegendPrice(matchedBar.close) : ''
  }

  function onPointerLeave(): void {
    callbacks.onCrosshairMove(props.cellId, null)
  }

  onMounted(async () => {
    const stageHost = domRefs.stageHostRef.value
    const container = domRefs.containerRef.value
    const canvasLayer = domRefs.canvasLayerRef.value
    const xAxisCanvas = domRefs.xAxisCanvasRef.value
    const rightAxisLayer = domRefs.rightAxisRef.value
    if (!stageHost || !container || !canvasLayer || !xAxisCanvas || !rightAxisLayer) return

    const desiredInitial =
      props.syncInterval && props.primarySpec?.period
        ? toKLinePeriodOrFallback(props.primarySpec.period, props.defaultPeriod)
        : props.defaultPeriod
    const initialSpec = buildTargetSpec(props.primarySpec, desiredInitial)
    localPeriod.value = toKLinePeriodOrFallback(initialSpec?.period, desiredInitial)

    const ctrl = await createChartController({
      container,
      canvasLayer,
      rightAxisLayer,
      xAxisCanvas,
      bottomAxisHeight: 22,
      rightAxisWidth: 0,
      priceLabelWidth: 56,
      runtime: props.runtime,
      theme: props.theme,
      layoutRestore: false,
      layoutStorageId: `multi-pane-${props.cellId}`,
      settings: {
        rendererBackend: 'canvas',
        theme: props.theme,
      },
    })
    if (disposed) {
      await ctrl.dispose()
      return
    }
    localController.value = ctrl
    disposeInput = bindChartInput(ctrl, {
      surface: container,
      wheelTarget: stageHost,
      axisTargets: [rightAxisLayer],
    })
    if (initialSpec) {
      void ctrl.setPrimaryMarket(initialSpec)
    }
    callbacks.onControllerReady(props.cellId, ctrl)

    ctrl.useRenderer({
      id: `sync-probe-${props.cellId}`,
      role: 'overlay',
      pane: MAIN_PANE_ID,
      z: 0,
      visible: true,
      paint: (ctx) => {
        const bars = (ctx.data as readonly KLineData[]).slice()
        frameGeometryCache = {
          centers: ctx.kLineCenters.slice(),
          start: ctx.range.start,
          bars,
          timestamps: bars.map((bar) => bar.timestamp),
        }
        recomputeSyncedCrosshair()
      },
      dispose: () => {
        frameGeometryCache = null
      },
    })

    unsubs.push(
      ctrl.symbols.subscribe(() => {
        const currentPeriod = ctrl.symbols.peek()[0]?.period
        if (currentPeriod) {
          localPeriod.value = toKLinePeriodOrFallback(currentPeriod, localPeriod.value)
        }
      }),
      ctrl.interactionState.subscribe(() => {
        const snap = ctrl.interactionState.peek()
        const idx = snap.hoveredIndex
        if (idx === null || idx < 0) {
          callbacks.onCrosshairMove(props.cellId, null)
          return
        }
        const bar = ctrl.getData()[idx]
        callbacks.onCrosshairMove(props.cellId, bar ? bar.timestamp : null)
      }),
    )
  })

  watch(
    () => props.theme,
    (nextTheme) => {
      localController.value?.setTheme(nextTheme)
    },
  )

  watch(
    () => props.primarySpec,
    (nextPrimary) => {
      if (!nextPrimary) return
      const existing = controllerSymbols.value[0]
      if (!existing || props.syncSymbol) {
        const period =
          props.syncInterval && nextPrimary.period
            ? toKLinePeriodOrFallback(nextPrimary.period, localPeriod.value)
            : localPeriod.value
        void applySpec(buildTargetSpec(nextPrimary, period))
      } else if (props.syncInterval && nextPrimary.period) {
        const period = toKLinePeriodOrFallback(nextPrimary.period, localPeriod.value)
        if (period !== localPeriod.value) {
          void applySpec(buildTargetSpec(existing, period))
        }
      }
    },
  )

  watch(
    () => props.crosshairBroadcast,
    () => {
      recomputeSyncedCrosshair()
    },
  )

  watch(
    () => props.syncedRange,
    (range) => {
      if (!props.syncTimeRange || !range || props.focused) return
      localController.value?.frameTimeRange(range.from, range.to)
    },
  )

  onBeforeUnmount(() => {
    disposed = true
    disposeInput?.()
    disposeInput = null
    for (const unsub of unsubs) unsub()
    unsubs.length = 0
    const ctrl = localController.value
    localController.value = null
    callbacks.onControllerReady(props.cellId, null)
    if (ctrl) void ctrl.dispose()
  })

  return {
    localPeriod,
    rightAxisWidthPx,
    syncedCrosshairX,
    syncedBarSummary,
    symbolCode,
    symbolName,
    avatarSymbol,
    paneLabel,
    selectPeriod,
    onPointerLeave,
  }
}
