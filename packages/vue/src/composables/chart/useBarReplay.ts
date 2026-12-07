/**
 * K 线历史回放（Bar Replay）状态机与播放控制 composable。
 *
 * 负责维护选点态、暂停/倍速播放定时器以及光标切点候选计算，组件模板只消费只读状态与动作。
 */
import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import { computed, onBeforeUnmount, type Ref, ref, shallowRef, watch } from 'vue'

/** 历史回放 UI 状态机。 */
export type ReplayUiMode = 'idle' | 'selecting' | 'paused' | 'playing'

/** 回放浮层所需的最小控制器契约。 */
export type BarReplayController = Pick<
  ChartController,
  | 'replayCutoff'
  | 'data'
  | 'getRawData'
  | 'setReplayCutoff'
  | 'stepReplay'
  | 'useRenderer'
  | 'removeRenderer'
>

const SPEEDS = [
  { label: '0.5x', ms: 1100 },
  { label: '1x', ms: 600 },
  { label: '2x', ms: 300 },
  { label: '5x', ms: 130 },
  { label: '10x', ms: 65 },
] as const

const LAYER_ID = 'bar-replay-cursor-probe'

/** 格式化回放时间标签：日线显示日期，日内周期补齐时分。 */
export function formatReplayDateLabel(ts: number): string {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = d.getHours()
  const mm = d.getMinutes()
  if (hh === 0 && mm === 0) return `${y}-${m}-${day}`
  return `${m}-${day} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

/**
 * 绑定图表控制器的回放会话生命周期。
 *
 * @param controllerRef 图表控制器响应式引用
 * @param activeRef 顶栏受控开关引用
 * @param onActiveChange 受控开关回写回调
 */
export function useBarReplay(
  controllerRef: Readonly<Ref<BarReplayController | null>>,
  activeRef: Readonly<Ref<boolean>>,
  onActiveChange: (active: boolean) => void,
) {
  const replayCutoff = useControllerSignal(
    controllerRef,
    (api) => api.replayCutoff,
    () => null,
  )
  const visibleData = useControllerSignal(
    controllerRef,
    (api) => api.data,
    () => [],
  )

  const mode = ref<ReplayUiMode>('idle')
  const speedIdx = ref(1)
  const selectorMaskRef = shallowRef<HTMLElement | null>(null)
  const hoverCandidate = shallowRef<{ x: number; timestamp: number } | null>(null)

  let frameSnapshot: {
    centers: readonly number[]
    start: number
    timestamps: readonly number[]
  } | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  const currentSpeed = computed(() => SPEEDS[speedIdx.value] ?? SPEEDS[1])

  const rawBars = computed(() => {
    void visibleData.value
    void replayCutoff.value
    return controllerRef.value?.getRawData() ?? []
  })

  const totalBarCount = computed(() => rawBars.value.length)
  const currentBarOrder = computed(() => {
    const cutoff = replayCutoff.value
    if (cutoff === null) return totalBarCount.value
    const count = rawBars.value.filter((bar) => bar.timestamp <= cutoff).length
    return Math.max(1, count)
  })

  const atEnd = computed(
    () => totalBarCount.value === 0 || currentBarOrder.value >= totalBarCount.value,
  )

  const cutoffDateLabel = computed(() => {
    const cutoff = replayCutoff.value ?? visibleData.value.at(-1)?.timestamp
    return cutoff !== undefined ? formatReplayDateLabel(cutoff) : '—'
  })

  function clearPlayTimer(): void {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  function stopPlaying(): void {
    clearPlayTimer()
    if (mode.value === 'playing') mode.value = 'paused'
  }

  function startPlayTimer(): void {
    clearPlayTimer()
    timer = setInterval(() => {
      const ctrl = controllerRef.value
      if (!ctrl) {
        stopPlaying()
        return
      }
      ctrl.stepReplay(1)
      if (atEnd.value) stopPlaying()
    }, currentSpeed.value.ms)
  }

  function enterSelecting(): void {
    clearPlayTimer()
    hoverCandidate.value = null
    mode.value = 'selecting'
  }

  function applyCutoffTimestamp(ts: number): void {
    const ctrl = controllerRef.value
    if (!ctrl) return
    clearPlayTimer()
    ctrl.setReplayCutoff(ts)
    hoverCandidate.value = null
    mode.value = 'paused'
  }

  function applyOffsetCutoff(barsBack: number): void {
    const bars = rawBars.value
    if (bars.length < 3) return
    const targetIdx = Math.max(1, bars.length - 1 - barsBack)
    applyCutoffTimestamp(bars[targetIdx]!.timestamp)
  }

  function applyMidpointCutoff(): void {
    const bars = rawBars.value
    if (bars.length < 3) return
    const targetIdx = Math.max(1, Math.floor(bars.length * 0.6))
    applyCutoffTimestamp(bars[targetIdx]!.timestamp)
  }

  function onSelectorMove(event: PointerEvent): void {
    const mask = selectorMaskRef.value
    const snap = frameSnapshot
    if (!mask || !snap || snap.centers.length === 0) return
    const rect = mask.getBoundingClientRect()
    const localX = event.clientX - rect.left
    let bestIdx = 0
    let bestDist = Number.POSITIVE_INFINITY
    for (let i = 0; i < snap.centers.length; i++) {
      const dist = Math.abs(snap.centers[i]! - localX)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = i
      }
    }
    const barIndex = snap.start + bestIdx
    const ts = snap.timestamps[barIndex]
    const center = snap.centers[bestIdx]
    if (ts !== undefined && center !== undefined) {
      hoverCandidate.value = { x: Math.round(center), timestamp: ts }
    }
  }

  function clearHoverCandidate(): void {
    hoverCandidate.value = null
  }

  function confirmHoverCutoff(): void {
    if (hoverCandidate.value) {
      applyCutoffTimestamp(hoverCandidate.value.timestamp)
      return
    }
    applyOffsetCutoff(30)
  }

  function togglePlay(): void {
    if (mode.value === 'playing') {
      stopPlaying()
      return
    }
    if (atEnd.value) return
    mode.value = 'playing'
    startPlayTimer()
  }

  function stepOnce(): void {
    stopPlaying()
    controllerRef.value?.stepReplay(1)
  }

  function cycleSpeed(): void {
    speedIdx.value = (speedIdx.value + 1) % SPEEDS.length
    if (mode.value === 'playing') startPlayTimer()
  }

  function exitReplay(): void {
    clearPlayTimer()
    hoverCandidate.value = null
    controllerRef.value?.setReplayCutoff(null)
    mode.value = 'idle'
    onActiveChange(false)
  }

  watch(
    activeRef,
    (next) => {
      if (next) {
        if (mode.value === 'idle') {
          if (replayCutoff.value !== null) mode.value = 'paused'
          else enterSelecting()
        }
      } else if (mode.value !== 'idle') {
        exitReplay()
      }
    },
    { immediate: true },
  )

  watch(replayCutoff, (cutoff) => {
    if (cutoff === null && mode.value !== 'selecting' && mode.value !== 'idle') {
      mode.value = 'idle'
      onActiveChange(false)
    }
  })

  watch(
    controllerRef,
    (chart, _, onCleanup) => {
      if (!chart) return
      chart.useRenderer({
        id: LAYER_ID,
        role: 'overlay',
        pane: MAIN_PANE_ID,
        z: 0,
        visible: true,
        paint: (ctx) => {
          frameSnapshot = {
            centers: ctx.kLineCenters.slice(),
            start: ctx.range.start,
            timestamps: ctx.data.map((bar) => bar.timestamp),
          }
        },
        dispose: () => {
          frameSnapshot = null
        },
      })
      onCleanup(() => chart.removeRenderer(LAYER_ID))
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    clearPlayTimer()
  })

  return {
    mode,
    selectorMaskRef,
    hoverCandidate,
    currentSpeed,
    totalBarCount,
    currentBarOrder,
    atEnd,
    cutoffDateLabel,
    enterSelecting,
    applyOffsetCutoff,
    applyMidpointCutoff,
    onSelectorMove,
    clearHoverCandidate,
    confirmHoverCutoff,
    togglePlay,
    stepOnce,
    cycleSpeed,
    exitReplay,
  }
}
