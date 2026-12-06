<!--
  策略测试器底部抽屉：
  - 嵌入图表工作区底部（RangePresetBar 上方），可上下拖拽调整高度；
  - 零未来函数逐根回测当前 K 线序列，覆盖绩效概览、净值曲线、逐笔成交明细与参数调优；
  - 支持在主图一键标注近期开平仓价位线，关闭开关或卸载时自动清理。
-->
<template>
  <section
    class="strategy-tester"
    :style="{ height: `${drawerHeight}px` }"
    aria-label="策略测试器"
  >
    <div
      class="strategy-tester__resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label="拖拽调整策略测试器高度"
      @pointerdown="startResize"
    />

    <header class="strategy-tester__bar">
      <div class="strategy-tester__strategies" role="group" aria-label="回测策略模板">
        <BaseButton
          v-for="item in STRATEGIES"
          :key="item.id"
          variant="chip"
          :aria-pressed="strategyId === item.id"
          @click="strategyId = item.id"
        >
          {{ item.label }}
        </BaseButton>
      </div>

      <BaseTabs
        v-model="activeTab"
        variant="compact"
        :tabs="TABS"
        aria-label="策略测试器视图"
      />

      <div class="strategy-tester__actions">
        <label class="strategy-tester__signal-toggle">
          <ToggleSwitch
            size="compact"
            :model-value="plotSignals"
            label="在图表标注买卖价位"
            @update:model-value="onTogglePlotSignals"
          />
          <span>图上标信号</span>
        </label>
        <BaseTooltip content="收起策略测试器" placement="top" trigger-display="contents">
          <BaseIconButton size="sm" label="收起策略测试器" @click="emit('close')">
            <IconTablerX aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </div>
    </header>

    <BaseEmptyState v-if="bars.length < 30" size="compact">
      当前 K 线不足 30 根，切换更长历史或加载品种后自动运行回测
    </BaseEmptyState>

    <!-- 页签 1：绩效概览 + 净值曲线 -->
    <div v-else-if="activeTab === 'overview'" class="strategy-tester__overview">
      <dl class="tester-metrics">
        <div v-for="metric in metricItems" :key="metric.label" class="tester-metrics__item">
          <dt class="tester-metrics__label">{{ metric.label }}</dt>
          <dd class="tester-metrics__val" :class="metric.toneClass">{{ metric.value }}</dd>
        </div>
      </dl>

      <div class="tester-curve" aria-label="策略净值曲线">
        <svg
          v-if="equityPath"
          class="tester-curve__svg"
          viewBox="0 0 640 96"
          preserveAspectRatio="none"
        >
          <line
            x1="0"
            :y1="baselineY"
            x2="640"
            :y2="baselineY"
            class="tester-curve__baseline"
          />
          <path :d="equityAreaPath" class="tester-curve__area" :class="netToneClass" />
          <path :d="equityPath" class="tester-curve__line" :class="netToneClass" />
        </svg>
      </div>
    </div>

    <!-- 页签 2：逐笔交易明细 -->
    <div v-else-if="activeTab === 'trades'" class="strategy-tester__trades">
      <div class="trades-head" aria-hidden="true">
        <span>#</span>
        <span>方向</span>
        <span>开仓时间</span>
        <span>开仓价</span>
        <span>平仓时间</span>
        <span>平仓价</span>
        <span>单笔收益</span>
        <span>累计净值</span>
      </div>
      <div class="trades-scroll">
        <BaseEmptyState v-if="report.trades.length === 0" size="compact">
          当前参数下未触发交易信号，可在“参数配置”中调低周期阈值
        </BaseEmptyState>
        <ul v-else class="trades-list">
          <li v-for="trade in reversedTrades" :key="trade.index" class="trades-row">
            <button
              type="button"
              class="trades-row__btn"
              @click="focusTrade(trade)"
            >
              <span class="is-mono is-muted">#{{ trade.index }}</span>
              <span :class="trade.side === 'long' ? 'is-up' : 'is-down'">
                {{ trade.side === 'long' ? '做多' : '做空' }}
              </span>
              <span class="is-mono is-muted">{{ formatTime(trade.entryTime) }}</span>
              <span class="is-mono">{{ formatPrice(trade.entryPrice) }}</span>
              <span class="is-mono is-muted">{{ formatTime(trade.exitTime) }}</span>
              <span class="is-mono">{{ formatPrice(trade.exitPrice) }}</span>
              <span class="is-mono" :class="trade.pnlPct >= 0 ? 'is-up' : 'is-down'">
                {{ trade.pnlPct >= 0 ? '+' : '' }}{{ trade.pnlPct.toFixed(2) }}%
              </span>
              <span class="is-mono">{{ trade.equityAfter.toFixed(3) }}x</span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <!-- 页签 3：参数配置 -->
    <div v-else class="strategy-tester__params">
      <div class="params-grid">
        <label class="params-field">
          <span class="params-field__label">{{ fastParamLabel }}</span>
          <BaseInput v-model="fastInput" type="number" />
        </label>
        <label class="params-field">
          <span class="params-field__label">{{ slowParamLabel }}</span>
          <BaseInput v-model="slowInput" type="number" />
        </label>
        <label class="params-field">
          <span class="params-field__label">单边手续费 (bp)</span>
          <BaseInput v-model="feeBpsInput" type="number" />
        </label>
        <div class="params-field">
          <span class="params-field__label">交易方向</span>
          <div class="params-field__chips">
            <BaseButton
              variant="chip"
              :aria-pressed="directionMode === 'long_only'"
              @click="directionMode = 'long_only'"
            >
              仅做多
            </BaseButton>
            <BaseButton
              variant="chip"
              :aria-pressed="directionMode === 'both'"
              @click="directionMode = 'both'"
            >
              多空双向
            </BaseButton>
          </div>
        </div>
      </div>
      <p class="params-note">
        回测按次根开盘成交（无未来函数），样本共 {{ bars.length }} 根 K 线；点击“交易明细”中的任意成交可将图表定位至对应波段。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue'
  import IconTablerX from '~icons/tabler/x'

  type StrategyId = 'ema_cross' | 'rsi_reversion' | 'donchian_breakout' | 'macd_trend'
  type TesterTabId = 'overview' | 'trades' | 'params'

  interface TradeRecord {
    index: number
    side: 'long' | 'short'
    entryTime: number
    entryPrice: number
    exitTime: number
    exitPrice: number
    pnlPct: number
    equityAfter: number
  }

  const MIN_HEIGHT = 164
  const MAX_HEIGHT = 380

  const STRATEGIES: ReadonlyArray<{ id: StrategyId; label: string }> = [
    { id: 'ema_cross', label: '双均线趋势' },
    { id: 'rsi_reversion', label: 'RSI 超卖回归' },
    { id: 'donchian_breakout', label: '海龟突破' },
    { id: 'macd_trend', label: 'MACD 共振' },
  ]

  const TABS: ReadonlyArray<{ id: TesterTabId; label: string }> = [
    { id: 'overview', label: '绩效概览' },
    { id: 'trades', label: '交易明细' },
    { id: 'params', label: '参数配置' },
  ]

  const props = defineProps<{
    controller: ChartController | null
  }>()

  const emit = defineEmits<{ close: [] }>()

  const drawerHeight = ref(208)
  const strategyId = ref<StrategyId>('ema_cross')
  const activeTab = ref<TesterTabId>('overview')
  const directionMode = ref<'long_only' | 'both'>('long_only')
  const fastInput = ref('9')
  const slowInput = ref('21')
  const feeBpsInput = ref('5')
  const plotSignals = ref(false)
  const signalDrawingIds = ref<string[]>([])

  const controllerRef = toRef(props, 'controller')
  const bars = useControllerSignal(
    controllerRef,
    (ctrl) => ctrl.data,
    () => [],
  )

  watch(strategyId, (next) => {
    if (next === 'ema_cross') {
      fastInput.value = '9'
      slowInput.value = '21'
    } else if (next === 'rsi_reversion') {
      fastInput.value = '14'
      slowInput.value = '32'
    } else if (next === 'donchian_breakout') {
      fastInput.value = '20'
      slowInput.value = '10'
    } else {
      fastInput.value = '12'
      slowInput.value = '26'
    }
  })

  const fastParamLabel = computed(() => {
    if (strategyId.value === 'rsi_reversion') return 'RSI 周期'
    if (strategyId.value === 'donchian_breakout') return '突破通道周期'
    return '快线周期'
  })

  const slowParamLabel = computed(() => {
    if (strategyId.value === 'rsi_reversion') return '超卖阈值 (20-45)'
    if (strategyId.value === 'donchian_breakout') return '止盈回撤通道'
    return '慢线周期'
  })

  // ── 拖拽高度 ──
  let startY = 0
  let startHeight = 208

  function onPointerMove(e: PointerEvent): void {
    const delta = startY - e.clientY
    drawerHeight.value = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(startHeight + delta)))
  }

  function stopResize(): void {
    document.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerup', stopResize)
    document.removeEventListener('pointercancel', stopResize)
  }

  function startResize(e: PointerEvent): void {
    e.preventDefault()
    startY = e.clientY
    startHeight = drawerHeight.value
    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerup', stopResize)
    document.addEventListener('pointercancel', stopResize)
  }

  // ── 指标序列与零未来函数回测引擎 ──
  function calcEma(values: readonly number[], period: number): number[] {
    const k = 2 / (Math.max(1, period) + 1)
    const out: number[] = []
    let prev = values[0] ?? 0
    for (let i = 0; i < values.length; i++) {
      const v = values[i] ?? prev
      prev = i === 0 ? v : v * k + prev * (1 - k)
      out.push(prev)
    }
    return out
  }

  function calcRsi(values: readonly number[], period: number): number[] {
    const p = Math.max(2, period)
    const out = new Array<number>(values.length).fill(50)
    let avgGain = 0
    let avgLoss = 0
    for (let i = 1; i < values.length; i++) {
      const diff = (values[i] ?? 0) - (values[i - 1] ?? 0)
      const gain = diff > 0 ? diff : 0
      const loss = diff < 0 ? -diff : 0
      if (i <= p) {
        avgGain += gain / p
        avgLoss += loss / p
      } else {
        avgGain = (avgGain * (p - 1) + gain) / p
        avgLoss = (avgLoss * (p - 1) + loss) / p
      }
      if (i >= p) {
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss)
      }
    }
    return out
  }

  const report = computed(() => {
    const series = bars.value
    if (series.length < 30) {
      return {
        netReturnPct: 0,
        winRatePct: 0,
        profitFactor: 0,
        maxDrawdownPct: 0,
        sharpe: 0,
        trades: [] as TradeRecord[],
        equityCurve: [] as number[],
      }
    }

    const closes = series.map((b) => b.close)
    const fast = Math.max(2, Math.min(120, Number.parseInt(fastInput.value, 10) || 9))
    const slow = Math.max(3, Math.min(240, Number.parseInt(slowInput.value, 10) || 21))
    const feeRate = Math.max(0, (Number.parseFloat(feeBpsInput.value) || 0) / 10_000)
    const allowShort = directionMode.value === 'both'

    // desired[i] 为第 i 根收盘后产生的目标仓位 (1, 0, -1)，在第 i+1 根 open 成交
    const desired = new Array<number>(series.length).fill(0)
    if (strategyId.value === 'ema_cross') {
      const f = calcEma(closes, fast)
      const s = calcEma(closes, Math.max(fast + 2, slow))
      for (let i = 1; i < series.length; i++) {
        if ((f[i] ?? 0) > (s[i] ?? 0)) desired[i] = 1
        else if ((f[i] ?? 0) < (s[i] ?? 0)) desired[i] = allowShort ? -1 : 0
      }
    } else if (strategyId.value === 'rsi_reversion') {
      const rsi = calcRsi(closes, fast)
      const oversold = Math.min(48, Math.max(15, slow))
      const overbought = 100 - oversold
      let state = 0
      for (let i = 1; i < series.length; i++) {
        const r = rsi[i] ?? 50
        if (r <= oversold) state = 1
        else if (r >= overbought) state = allowShort ? -1 : 0
        desired[i] = state
      }
    } else if (strategyId.value === 'donchian_breakout') {
      const entryWin = Math.max(5, fast)
      const exitWin = Math.max(3, slow)
      let state = 0
      for (let i = Math.max(entryWin, exitWin); i < series.length; i++) {
        let hh = -Infinity
        let ll = Infinity
        for (let j = i - entryWin; j < i; j++) {
          hh = Math.max(hh, series[j]?.high ?? hh)
          ll = Math.min(ll, series[j]?.low ?? ll)
        }
        let exitLow = Infinity
        let exitHigh = -Infinity
        for (let j = i - exitWin; j < i; j++) {
          exitLow = Math.min(exitLow, series[j]?.low ?? exitLow)
          exitHigh = Math.max(exitHigh, series[j]?.high ?? exitHigh)
        }
        const c = series[i]?.close ?? 0
        if (c > hh) state = 1
        else if (state === 1 && c < exitLow) state = 0
        if (allowShort) {
          if (c < ll) state = -1
          else if (state === -1 && c > exitHigh) state = 0
        }
        desired[i] = state
      }
    } else {
      const emaF = calcEma(closes, fast)
      const emaS = calcEma(closes, Math.max(fast + 4, slow))
      const dif = closes.map((_, idx) => (emaF[idx] ?? 0) - (emaS[idx] ?? 0))
      const dea = calcEma(dif, 9)
      for (let i = 1; i < series.length; i++) {
        if ((dif[i] ?? 0) > (dea[i] ?? 0)) desired[i] = 1
        else desired[i] = allowShort ? -1 : 0
      }
    }

    let pos = 0
    let entryPrice = 0
    let entryTime = 0
    let equity = 1
    let peak = 1
    let maxDd = 0
    let grossWin = 0
    let grossLoss = 0
    let wins = 0
    const trades: TradeRecord[] = []
    const equityCurve: number[] = [1]
    const barReturns: number[] = []

    for (let i = 1; i < series.length; i++) {
      const bar = series[i]
      const prevSignal = desired[i - 1] ?? 0
      if (!bar) continue

      if (pos !== prevSignal) {
        if (pos !== 0 && entryPrice > 0) {
          const rawRet =
            pos === 1 ? (bar.open - entryPrice) / entryPrice : (entryPrice - bar.open) / entryPrice
          const netRet = rawRet - 2 * feeRate
          equity *= 1 + netRet
          if (netRet > 0) {
            wins += 1
            grossWin += netRet
          } else {
            grossLoss += Math.abs(netRet)
          }
          trades.push({
            index: trades.length + 1,
            side: pos === 1 ? 'long' : 'short',
            entryTime,
            entryPrice,
            exitTime: bar.timestamp,
            exitPrice: bar.open,
            pnlPct: netRet * 100,
            equityAfter: equity,
          })
        }
        pos = prevSignal
        if (pos !== 0) {
          entryPrice = bar.open
          entryTime = bar.timestamp
        } else {
          entryPrice = 0
          entryTime = 0
        }
      }

      // 浮动净值用于最大回撤与净值曲线计算
      let markEquity = equity
      if (pos !== 0 && entryPrice > 0) {
        const floating =
          pos === 1
            ? (bar.close - entryPrice) / entryPrice - feeRate
            : (entryPrice - bar.close) / entryPrice - feeRate
        markEquity = equity * (1 + floating)
      }
      if (markEquity > peak) peak = markEquity
      const dd = peak > 0 ? (peak - markEquity) / peak : 0
      if (dd > maxDd) maxDd = dd
      const prevMark = equityCurve.at(-1) ?? 1
      equityCurve.push(markEquity)
      barReturns.push(prevMark > 0 ? (markEquity - prevMark) / prevMark : 0)
    }

    const finalEquity = equityCurve.at(-1) ?? 1
    const mean =
      barReturns.length > 0 ? barReturns.reduce((a, b) => a + b, 0) / barReturns.length : 0
    const variance =
      barReturns.length > 1
        ? barReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / (barReturns.length - 1)
        : 0
    const std = Math.sqrt(variance)
    const sharpe = std > 1e-9 ? (mean / std) * Math.sqrt(252) : 0

    return {
      netReturnPct: (finalEquity - 1) * 100,
      winRatePct: trades.length > 0 ? (wins / trades.length) * 100 : 0,
      profitFactor: grossLoss > 1e-9 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0,
      maxDrawdownPct: maxDd * 100,
      sharpe,
      trades,
      equityCurve,
    }
  })

  const reversedTrades = computed(() => [...report.value.trades].reverse())
  const netToneClass = computed(() => (report.value.netReturnPct >= 0 ? 'is-up' : 'is-down'))

  const metricItems = computed(() => {
    const r = report.value
    const sign = r.netReturnPct >= 0 ? '+' : ''
    return [
      {
        label: '累计净收益',
        value: `${sign}${r.netReturnPct.toFixed(2)}%`,
        toneClass: r.netReturnPct >= 0 ? 'is-up' : 'is-down',
      },
      {
        label: '总成交笔数',
        value: `${r.trades.length} 笔`,
        toneClass: '',
      },
      {
        label: '胜率',
        value: `${r.winRatePct.toFixed(1)}%`,
        toneClass: r.winRatePct >= 50 ? 'is-up' : '',
      },
      {
        label: '盈亏因子',
        value: r.profitFactor.toFixed(2),
        toneClass:
          r.profitFactor >= 1.2
            ? 'is-up'
            : r.profitFactor < 1 && r.trades.length > 0
              ? 'is-down'
              : '',
      },
      {
        label: '最大回撤',
        value: `-${r.maxDrawdownPct.toFixed(2)}%`,
        toneClass: 'is-down',
      },
      {
        label: '年化夏普',
        value: r.sharpe.toFixed(2),
        toneClass: r.sharpe >= 1 ? 'is-up' : '',
      },
    ]
  })

  // ── SVG 净值曲线投影 ──
  const curveGeometry = computed(() => {
    const pts = report.value.equityCurve
    if (pts.length < 2) return { line: '', area: '', baselineY: 48 }
    const step = Math.max(1, Math.floor(pts.length / 160))
    const sampled: number[] = []
    for (let i = 0; i < pts.length; i += step) sampled.push(pts[i] ?? 1)
    if (sampled.at(-1) !== pts.at(-1)) sampled.push(pts.at(-1) ?? 1)

    const minV = Math.min(...sampled, 1)
    const maxV = Math.max(...sampled, 1)
    const span = Math.max(1e-6, maxV - minV)
    const padY = 8
    const h = 96 - padY * 2
    const w = 640
    const toY = (v: number) => padY + (1 - (v - minV) / span) * h
    const coords = sampled.map((v, idx) => {
      const x = (idx / Math.max(1, sampled.length - 1)) * w
      return `${x.toFixed(1)},${toY(v).toFixed(1)}`
    })
    const base = Math.min(92, Math.max(4, toY(1)))
    return {
      line: `M ${coords.join(' L ')}`,
      area: `M 0,${base.toFixed(1)} L ${coords.join(' L ')} L ${w},${base.toFixed(1)} Z`,
      baselineY: base,
    }
  })

  const equityPath = computed(() => curveGeometry.value.line)
  const equityAreaPath = computed(() => curveGeometry.value.area)
  const baselineY = computed(() => curveGeometry.value.baselineY)

  // ── 图上标买卖信号 ──
  function clearSignalDrawings(): void {
    const ctrl = props.controller
    if (ctrl && signalDrawingIds.value.length > 0) {
      ctrl.removeBatch(signalDrawingIds.value)
    }
    signalDrawingIds.value = []
  }

  function syncSignalDrawings(): void {
    clearSignalDrawings()
    const ctrl = props.controller
    if (!plotSignals.value || !ctrl) return
    const recent = report.value.trades.slice(-6)
    const created: string[] = []
    for (const t of recent) {
      const obj = ctrl.createDrawing({
        kind: 'trend-line',
        paneId: 'main',
        anchors: [
          { timestamp: t.entryTime, price: t.entryPrice },
          { timestamp: t.exitTime, price: t.exitPrice },
        ],
        style: {
          stroke: t.pnlPct >= 0 ? 'rgb(8, 153, 129)' : 'rgb(242, 54, 69)',
          strokeWidth: 2,
          strokeStyle: 'dashed',
        },
      })
      created.push(obj.id)
    }
    signalDrawingIds.value = created
  }

  function onTogglePlotSignals(next: boolean): void {
    plotSignals.value = next
    syncSignalDrawings()
  }

  watch(
    () => report.value.trades,
    () => {
      if (plotSignals.value) syncSignalDrawings()
    },
  )

  function focusTrade(trade: TradeRecord): void {
    const ctrl = props.controller
    if (!ctrl) return
    const series = bars.value
    const startIdx = series.findIndex((b) => b.timestamp >= trade.entryTime)
    const endIdx = series.findIndex((b) => b.timestamp >= trade.exitTime)
    if (startIdx >= 0) {
      const from = series[Math.max(0, startIdx - 15)]?.timestamp ?? trade.entryTime
      const to =
        series[Math.min(series.length - 1, Math.max(startIdx, endIdx) + 15)]?.timestamp ??
        trade.exitTime
      if (to > from) ctrl.frameTimeRange(from, to)
    }
  }

  function formatPrice(v: number): string {
    if (!Number.isFinite(v)) return '—'
    return Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(4)
  }

  function formatTime(ts: number): string {
    const d = new Date(ts)
    const y = String(d.getFullYear()).slice(-2)
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  onBeforeUnmount(() => {
    stopResize()
    clearSignalDrawings()
  })
</script>

<style scoped>
  .strategy-tester {
    position: relative;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    margin-top: var(--klc-space-4, 4px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-background);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    overflow: hidden;
    box-sizing: border-box;
  }

  .strategy-tester__resize {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5px;
    z-index: 1;
    cursor: ns-resize;
  }

  .strategy-tester__bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-12, 12px);
    height: 36px;
    padding: 0 var(--klc-space-8, 8px) 0 var(--klc-space-12, 12px);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-surround-background);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .strategy-tester__bar::-webkit-scrollbar {
    display: none;
  }

  .strategy-tester__strategies {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-2, 2px);
  }

  .strategy-tester__actions {
    margin-left: auto;
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }

  .strategy-tester__signal-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    white-space: nowrap;
    cursor: pointer;
  }

  /* ── 概览视图 ── */
  .strategy-tester__overview {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: var(--klc-space-8, 8px) var(--klc-space-12, 12px);
    gap: var(--klc-space-8, 8px);
  }

  .tester-metrics {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: var(--klc-space-8, 8px);
  }

  @media (max-width: 760px) {
    .tester-metrics {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .tester-metrics__item {
    min-width: 0;
  }

  .tester-metrics__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tester-metrics__val {
    margin: var(--klc-space-2, 2px) 0 0;
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-size: var(--klc-text-14-font-size, 14px);
    font-variant-numeric: tabular-nums;
    line-height: 20px;
    white-space: nowrap;
  }

  .tester-curve {
    flex: 1 1 auto;
    min-height: 54px;
    position: relative;
  }

  .tester-curve__svg {
    width: 100%;
    height: 100%;
    display: block;
  }

  .tester-curve__baseline {
    stroke: var(--klc-color-border-light);
    stroke-dasharray: 3 3;
    stroke-width: 1;
  }

  .tester-curve__line {
    fill: none;
    stroke-width: 1.75;
  }

  .tester-curve__line.is-up {
    stroke: var(--klc-color-performance-positive);
  }

  .tester-curve__line.is-down {
    stroke: var(--klc-color-performance-negative);
  }

  .tester-curve__area.is-up {
    fill: color-mix(in srgb, var(--klc-color-performance-positive) 14%, transparent);
  }

  .tester-curve__area.is-down {
    fill: color-mix(in srgb, var(--klc-color-performance-negative) 14%, transparent);
  }

  /* ── 交易明细视图 ── */
  .strategy-tester__trades {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .trades-head {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: 44px 52px repeat(6, minmax(0, 1fr));
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px);
    border-bottom: 1px solid var(--klc-color-border-light);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .trades-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }

  .trades-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .trades-row__btn {
    display: grid;
    grid-template-columns: 44px 52px repeat(6, minmax(0, 1fr));
    align-items: center;
    gap: var(--klc-space-8, 8px);
    width: 100%;
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .trades-row__btn:hover,
  .trades-row__btn:focus-visible {
    background: var(--klc-color-ui-hover);
    outline: 0;
  }

  /* ── 参数配置视图 ── */
  .strategy-tester__params {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: var(--klc-space-12, 12px);
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8, 8px);
  }

  .params-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--klc-space-12, 12px);
  }

  @media (max-width: 760px) {
    .params-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .params-field {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-4, 4px);
    min-width: 0;
  }

  .params-field__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .params-field__chips {
    display: flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    min-height: 28px;
  }

  .params-note {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
  }

  .is-mono {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .is-up {
    color: var(--klc-color-performance-positive);
  }

  .is-down {
    color: var(--klc-color-performance-negative);
  }

  .is-muted {
    color: var(--klc-color-ui-muted);
  }
</style>
