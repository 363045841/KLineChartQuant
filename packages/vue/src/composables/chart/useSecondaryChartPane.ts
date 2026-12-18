/**
 * 分屏副窗格生命周期与联动 composable：
 * - 共享主图 MarketRuntime 连接池与行情缓存，默认启用 canvas 后端控制 WebGL 上下文开销；
 * - 协调品种联动、周期联动、可视时间范围联动及基于时间戳的十字线对齐；
 * - 十字线复用引擎的锁定竖线，不在宿主层自绘 DOM 线。
 */
import {
  createChartController,
  findNearestVisibleFrameIndex,
  formatLegendPrice,
  type MarketRuntime,
  type RendererBackend,
  type SymbolSpec,
} from '@363045841yyt/klinechart-core'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { bindChartInput } from '@363045841yyt/klinechart-core/input'
import {
  isKLineAdjustment,
  KLinePeriod,
  supportedBarPeriods,
} from '@363045841yyt/klinechart-core/market-data'
import { parseKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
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
  readonly rendererBackend: RendererBackend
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

/** 缺失周期沿用调用方给定的当前值；显式传入的周期必须是规范周期，非法值直接拒绝。 */
function resolvePeriod(value: string | undefined, fallback: KLinePeriod): KLinePeriod {
  return value === undefined ? fallback : parseKLinePeriod(value).period
}

/**
 * 挂载并管理单个分屏副窗格实例。
 *
 * @param props 窗格声明
 * @param domRefs 宿主提供的图表 DOM 挂点
 * @param callbacks 主工作台回调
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
  const syncedBarSummary = ref('')

  const effectiveRightAxis = useControllerSignal(
    localController,
    (ctrl) => ctrl.rightAxisEffectiveWidth,
    () => 68,
  )
  const rightAxisWidthPx = computed(() => Math.max(56, effectiveRightAxis.value))

  let disposeInput: (() => void) | null = null
  const unsubs: Array<() => void> = []
  let disposed = false
  /** 当前竖线锁是否由同步写入；卸载或关闭联动时只回收自己写入的锁。 */
  let syncedLockActive = false
  /** 已写入的逻辑索引与时间戳；帧几何重复提交时避免重复触发重绘。 */
  let syncedIndex: number | null = null
  let syncedTimestamp: number | null = null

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
  /** 顶栏快捷周期只展示该品种实际支持的项，避免点击后静默换周期。 */
  const supportedPeriods = computed<ReadonlyArray<string> | null>(() => {
    const instrument = activeInstrument.value
    if (instrument === null) return null
    const periods = supportedBarPeriods({ instrument: instrument.capabilities }, undefined)
    return periods.length > 0 ? periods : null
  })

  const frameGeometry = useControllerSignal(
    localController,
    (ctrl) => ctrl.frameGeometry,
    () => null,
  )

  /** 不支持的目标周期返回 null；调用方不再静默落到“第一个支持周期”。 */
  function buildTargetSpec(base: SymbolSpec | null, period: KLinePeriod): SymbolSpec | null {
    if (!base) return null
    const supported = supportedBarPeriods(
      { instrument: base.instrument.capabilities },
      base.adjust !== undefined && isKLineAdjustment(base.adjust) ? base.adjust : undefined,
    )
    return supported.includes(period) ? { ...base, period } : null
  }

  async function applySpec(next: SymbolSpec | null): Promise<void> {
    const ctrl = localController.value
    if (!ctrl || !next) return
    localPeriod.value = resolvePeriod(next.period, localPeriod.value)
    try {
      await ctrl.setPrimaryMarket(next)
    } catch {
      // 数据失败由 controller 的 dataError 呈现，副窗格不重复维护错误态。
    }
  }

  function selectPeriod(period: KLinePeriod): void {
    const nextSpec = buildTargetSpec(activeSpec.value, period)
    if (!nextSpec) return
    localPeriod.value = period
    void applySpec(nextSpec)
    callbacks.onPeriodChange(period)
  }

  function releaseSyncedCrosshair(): void {
    if (!syncedLockActive) return
    syncedLockActive = false
    syncedIndex = null
    syncedTimestamp = null
    localController.value?.unlockCrosshair()
  }

  /** 把广播时间戳映射成可见索引，并用引擎的锁定竖线显示；同时刷新窗格读数。 */
  function syncCrosshair(): void {
    const controller = localController.value
    const broadcast = props.crosshairBroadcast
    if (
      !controller ||
      !props.syncCrosshair ||
      !broadcast ||
      broadcast.sourceCellId === props.cellId
    ) {
      releaseSyncedCrosshair()
      syncedBarSummary.value = ''
      return
    }
    const index = findNearestVisibleFrameIndex(frameGeometry.value, broadcast.timestamp)
    if (index === null) {
      releaseSyncedCrosshair()
      syncedBarSummary.value = ''
      return
    }
    if (!syncedLockActive || syncedIndex !== index || syncedTimestamp !== broadcast.timestamp) {
      if (controller.lockCrosshairAt(index)) {
        syncedLockActive = true
        syncedIndex = index
        syncedTimestamp = broadcast.timestamp
      }
    }
    const bar = frameGeometry.value?.data[index]
    const close = bar && 'close' in bar ? bar.close : bar?.price
    syncedBarSummary.value = close === undefined ? '' : formatLegendPrice(close)
  }

  watch([() => props.crosshairBroadcast, frameGeometry, () => props.syncCrosshair], syncCrosshair, {
    immediate: true,
  })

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
        ? resolvePeriod(props.primarySpec.period, props.defaultPeriod)
        : props.defaultPeriod
    const initialSpec = buildTargetSpec(props.primarySpec, desiredInitial)
    localPeriod.value = resolvePeriod(initialSpec?.period, desiredInitial)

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
        rendererBackend: props.rendererBackend,
        theme: props.theme,
      },
    })
    if (disposed) {
      await ctrl.dispose()
      return
    }
    // 副窗格是纯展示实例：不参与工作台布局归档，也不写入隐藏归档。
    void ctrl.setLayoutAutoSave({ enabled: false }).catch(() => {})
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

    unsubs.push(
      ctrl.symbols.subscribe(() => {
        const currentPeriod = ctrl.symbols.peek()[0]?.period
        if (currentPeriod) localPeriod.value = resolvePeriod(currentPeriod, localPeriod.value)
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
            ? resolvePeriod(nextPrimary.period, localPeriod.value)
            : localPeriod.value
        void applySpec(buildTargetSpec(nextPrimary, period))
      } else if (props.syncInterval && nextPrimary.period) {
        const period = resolvePeriod(nextPrimary.period, localPeriod.value)
        const nextSpec = buildTargetSpec(existing, period)
        if (nextSpec && period !== localPeriod.value) {
          void applySpec(nextSpec)
        }
      }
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
    releaseSyncedCrosshair()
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
    syncedBarSummary,
    symbolCode,
    symbolName,
    avatarSymbol,
    paneLabel,
    supportedPeriods,
    selectPeriod,
    onPointerLeave,
  }
}
