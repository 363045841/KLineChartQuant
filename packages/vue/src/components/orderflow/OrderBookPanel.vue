<!--
  盘口与成交侧边面板：
  - 当数据源实现 DepthDataSource / TradeDataSource 时，实时流式订阅 L2 深度与逐笔成交；
  - 当数据源无 L2 深度（如日线 A 股/指数）时，自动回退为基于可见 K 线的筹码成交分布（Volume Profile）、放量异动与累计资金净流（CVD）；
  - 点击任意价位行可在主图一键画出水平参考价位线。
-->
<template>
  <section class="orderbook-panel" aria-label="盘口与成交">
    <SidePanelHeader title="盘口与成交">
      <template #actions>
        <span class="orderbook-panel__badge" :class="{ 'is-live': isLiveDepth }">
          {{ isLiveDepth ? 'L2 实时' : '筹码推演' }}
        </span>
      </template>
    </SidePanelHeader>

    <div class="orderbook-panel__tabs">
      <BaseTabs v-model="activeTab" :tabs="TABS" aria-label="盘口与资金流视图" />
    </div>

    <BaseEmptyState v-if="bars.length === 0 && !isLiveDepth" size="compact">
      <template #icon><IconTablerBook2 /></template>
      暂无盘口与成交数据
      <template #hint>加载品种行情后即可查看深度与筹码分布</template>
    </BaseEmptyState>

    <!-- 页签 1：L2 盘口深度 / 筹码成交分布 -->
    <div v-else-if="activeTab === 'book'" class="orderbook-panel__body">
      <div class="orderbook-imbalance" aria-label="多空力量比">
        <div class="orderbook-imbalance__labels">
          <span class="is-up">买方 {{ bidSharePct }}%</span>
          <span class="orderbook-imbalance__hint">点价位画参考线</span>
          <span class="is-down">卖方 {{ askSharePct }}%</span>
        </div>
        <div class="orderbook-imbalance__track">
          <div class="orderbook-imbalance__bid" :style="{ width: `${bidSharePct}%` }" />
          <div class="orderbook-imbalance__ask" :style="{ width: `${askSharePct}%` }" />
        </div>
      </div>

      <div class="orderbook-columns" aria-hidden="true">
        <span>价格</span>
        <span>{{ isLiveDepth ? '挂单量' : '分布量' }}</span>
        <span>累计</span>
      </div>

      <div class="orderbook-scroll">
        <ul class="orderbook-list" aria-label="上方卖盘或阻力筹码">
          <li v-for="row in askRows" :key="`ask-${row.priceKey}`" class="orderbook-row">
            <span
              class="orderbook-row__depth is-ask"
              :style="{ width: `${row.depthPct}%` }"
              aria-hidden="true"
            />
            <button
              type="button"
              class="orderbook-row__btn"
              @click="markPriceOnChart(row.price)"
            >
              <span class="orderbook-row__price is-down">
                {{ formatPrice(row.price) }}
                <em v-if="row.isPoc" class="orderbook-row__poc">POC</em>
              </span>
              <span class="orderbook-row__num">{{ formatVolume(row.size) }}</span>
              <span class="orderbook-row__num is-muted">{{ formatVolume(row.cumulative) }}</span>
            </button>
          </li>
        </ul>

        <div class="orderbook-spread">
          <span class="orderbook-spread__last" :class="lastChangeTone">
            {{ formatPrice(lastPrice) }}
          </span>
          <span class="orderbook-spread__meta">
            {{ spreadLabel }}
          </span>
        </div>

        <ul class="orderbook-list" aria-label="下方买盘或支撑筹码">
          <li v-for="row in bidRows" :key="`bid-${row.priceKey}`" class="orderbook-row">
            <span
              class="orderbook-row__depth is-bid"
              :style="{ width: `${row.depthPct}%` }"
              aria-hidden="true"
            />
            <button
              type="button"
              class="orderbook-row__btn"
              @click="markPriceOnChart(row.price)"
            >
              <span class="orderbook-row__price is-up">
                {{ formatPrice(row.price) }}
                <em v-if="row.isPoc" class="orderbook-row__poc">POC</em>
              </span>
              <span class="orderbook-row__num">{{ formatVolume(row.size) }}</span>
              <span class="orderbook-row__num is-muted">{{ formatVolume(row.cumulative) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <!-- 页签 2：逐笔大单 / 放量异动 K 线 -->
    <div v-else-if="activeTab === 'tape'" class="orderbook-panel__body">
      <div class="orderbook-columns" aria-hidden="true">
        <span>时间</span>
        <span>成交价</span>
        <span>{{ liveTrades.length > 0 ? '逐笔量' : '放量倍数' }}</span>
      </div>

      <div class="orderbook-scroll">
        <BaseEmptyState v-if="tapeRows.length === 0" size="compact">
          近期暂无显著放量异动
        </BaseEmptyState>
        <ul v-else class="orderbook-list">
          <li v-for="item in tapeRows" :key="item.id" class="orderbook-row">
            <button
              type="button"
              class="orderbook-row__btn"
              @click="focusTimestamp(item.timestamp, item.price)"
            >
              <span class="orderbook-row__time">{{ item.timeText }}</span>
              <span class="orderbook-row__price" :class="item.side === 'buy' ? 'is-up' : 'is-down'">
                {{ formatPrice(item.price) }}
              </span>
              <span class="orderbook-row__num" :class="item.side === 'buy' ? 'is-up' : 'is-down'">
                {{ item.sizeText }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <!-- 页签 3：资金流 CVD 与关键均值 -->
    <div v-else class="orderbook-panel__body">
      <div class="orderbook-scroll">
        <dl class="cvd-summary">
          <div v-for="stat in cvdSummaryRows" :key="stat.label" class="cvd-summary__row">
            <dt class="cvd-summary__key">{{ stat.label }}</dt>
            <dd class="cvd-summary__val" :class="stat.toneClass">{{ stat.value }}</dd>
          </div>
        </dl>

        <div class="cvd-section-header">
          <span>近 24 根 K 线主动净流向 (Delta)</span>
        </div>

        <ul class="cvd-bars">
          <li v-for="item in deltaSeries" :key="item.timestamp" class="cvd-bar-row">
            <span class="cvd-bar-row__time">{{ item.label }}</span>
            <div class="cvd-bar-row__track">
              <div
                class="cvd-bar-row__fill"
                :class="item.delta >= 0 ? 'is-up' : 'is-down'"
                :style="{ width: `${item.widthPct}%` }"
              />
            </div>
            <span class="cvd-bar-row__val" :class="item.delta >= 0 ? 'is-up' : 'is-down'">
              {{ item.delta >= 0 ? '+' : '' }}{{ formatVolume(item.delta) }}
            </span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import { useAppRuntime } from '@vue-src/composables/runtime/useAppRuntime.js'
  import { useToast } from '@vue-src/composables/toast/useToast.js'
  import SidePanelHeader from '@vue-src/features/side-panel/SidePanelHeader.vue'
  import { computed, onBeforeUnmount, ref, shallowRef, toRef, watch } from 'vue'
  import IconTablerBook2 from '~icons/tabler/book-2'

  type TabId = 'book' | 'tape' | 'cvd'
  interface BookRow {
    priceKey: string
    price: number
    size: number
    cumulative: number
    depthPct: number
    isPoc?: boolean
  }
  interface DepthSnapshotLike {
    readonly bids: ReadonlyArray<readonly [number, number]>
    readonly asks: ReadonlyArray<readonly [number, number]>
  }
  interface DepthDeltaLike {
    readonly side: 'bid' | 'ask'
    readonly price: number
    readonly size: number
  }
  interface TradeFrameLike {
    readonly type: string
    readonly trades?: ReadonlyArray<{
      readonly tradeId: string
      readonly timestamp: number
      readonly price: string
      readonly size: string
      readonly side: 'buy' | 'sell'
    }>
  }
  interface DepthAndTradesCapable {
    readonly depth?: {
      connect(instrument: unknown): {
        onSnapshot(cb: (snap: DepthSnapshotLike) => void): () => void
        onDelta(cb: (deltas: ReadonlyArray<DepthDeltaLike>) => void): () => void
        connect(): void
        destroy(): void
      }
    }
    readonly trades?: {
      connect(instrument: unknown): {
        subscribe(cb: (frame: TradeFrameLike) => void): () => void
        close(): void
      }
    }
  }

  interface LiveTradeItem {
    id: string
    timestamp: number
    price: number
    size: number
    side: 'buy' | 'sell'
  }

  const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
    { id: 'book', label: '盘口/筹码' },
    { id: 'tape', label: '逐笔异动' },
    { id: 'cvd', label: '资金流' },
  ]

  const props = defineProps<{
    controller: ChartController | null
  }>()

  const activeTab = ref<TabId>('book')
  const runtime = useAppRuntime()
  const toast = useToast()
  const controllerRef = toRef(props, 'controller')

  const symbols = useControllerSignal(
    controllerRef,
    (ctrl) => ctrl.symbols,
    () => [],
  )
  const bars = useControllerSignal(
    controllerRef,
    (ctrl) => ctrl.data,
    () => [],
  )
  const primarySpec = computed(() => symbols.value[0] ?? null)

  // ── 实时 L2 / 逐笔连接管理（当 Provider 支持 depth / trades 时自动挂载） ──
  const liveBids = shallowRef<ReadonlyArray<readonly [number, number]>>([])
  const liveAsks = shallowRef<ReadonlyArray<readonly [number, number]>>([])
  const liveTrades = shallowRef<ReadonlyArray<LiveTradeItem>>([])
  let teardownRealtime: (() => void) | null = null

  function disconnectRealtime(): void {
    teardownRealtime?.()
    teardownRealtime = null
    liveBids.value = []
    liveAsks.value = []
    liveTrades.value = []
  }

  watch(
    primarySpec,
    (spec) => {
      disconnectRealtime()
      if (!spec) return
      const rawProvider = runtime.market.market.registry.get(spec.instrument.source)
      if (!rawProvider) return
      const provider = rawProvider as typeof rawProvider & DepthAndTradesCapable
      const cleanups: Array<() => void> = []

      if (provider.depth) {
        try {
          const bookMapBids = new Map<number, number>()
          const bookMapAsks = new Map<number, number>()
          const syncMaps = () => {
            liveBids.value = [...bookMapBids.entries()]
              .filter(([, sz]) => sz > 0)
              .sort((a, b) => b[0] - a[0])
              .slice(0, 12)
            liveAsks.value = [...bookMapAsks.entries()]
              .filter(([, sz]) => sz > 0)
              .sort((a, b) => a[0] - b[0])
              .slice(0, 12)
          }
          const depthSource = provider.depth.connect(spec.instrument)
          cleanups.push(
            depthSource.onSnapshot((snap) => {
              bookMapBids.clear()
              bookMapAsks.clear()
              for (const [p, s] of snap.bids) if (s > 0) bookMapBids.set(p, s)
              for (const [p, s] of snap.asks) if (s > 0) bookMapAsks.set(p, s)
              syncMaps()
            }),
          )
          cleanups.push(
            depthSource.onDelta((deltas) => {
              for (const d of deltas) {
                const target = d.side === 'bid' ? bookMapBids : bookMapAsks
                if (d.size <= 0) target.delete(d.price)
                else target.set(d.price, d.size)
              }
              syncMaps()
            }),
          )
          depthSource.connect()
          cleanups.push(() => depthSource.destroy())
        } catch {
          // 源未配置实时深度时静默回退至筹码成交分布
        }
      }

      if (provider.trades) {
        try {
          const stream = provider.trades.connect(spec.instrument)
          cleanups.push(
            stream.subscribe((frame) => {
              if (frame.type !== 'trades' || !frame.trades || frame.trades.length === 0) return
              const incoming: LiveTradeItem[] = frame.trades.map((t) => ({
                id: t.tradeId,
                timestamp: t.timestamp,
                price: Number(t.price),
                size: Number(t.size),
                side: t.side,
              }))
              liveTrades.value = [...incoming.reverse(), ...liveTrades.value].slice(0, 40)
            }),
          )
          cleanups.push(() => stream.close())
        } catch {
          // 静默回退至放量 K 线异动
        }
      }

      if (cleanups.length > 0) {
        teardownRealtime = () => {
          for (const fn of cleanups) {
            try {
              fn()
            } catch {
              // ignore cleanup errors
            }
          }
        }
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(disconnectRealtime)

  const isLiveDepth = computed(() => liveBids.value.length > 0 && liveAsks.value.length > 0)

  const lastPrice = computed(() => {
    const bar = bars.value.at(-1)
    if (bar) return bar.close
    const bestBid = liveBids.value[0]?.[0]
    const bestAsk = liveAsks.value[0]?.[0]
    if (bestBid !== undefined && bestAsk !== undefined) return (bestBid + bestAsk) / 2
    return 0
  })

  const lastChangeTone = computed(() => {
    const len = bars.value.length
    if (len < 2) return 'is-flat'
    const curr = bars.value[len - 1]?.close ?? 0
    const prev = bars.value[len - 2]?.close ?? curr
    return curr > prev ? 'is-up' : curr < prev ? 'is-down' : 'is-flat'
  })

  // ── 筹码分布回退计算（最近 120 根 K 线分 16 档价位桶） ──
  const volumeProfileBook = computed(() => {
    const slice = bars.value.slice(-120)
    const last = slice.at(-1)
    if (!last || slice.length < 4) {
      return { asks: [] as BookRow[], bids: [] as BookRow[], pocPrice: 0 }
    }
    let minLow = Infinity
    let maxHigh = -Infinity
    for (const b of slice) {
      if (b.low < minLow) minLow = b.low
      if (b.high > maxHigh) maxHigh = b.high
    }
    const span = maxHigh - minLow
    if (!(span > 0)) {
      return { asks: [] as BookRow[], bids: [] as BookRow[], pocPrice: last.close }
    }
    const bucketCount = 16
    const step = span / bucketCount
    const buckets = Array.from({ length: bucketCount }, (_, i) => ({
      price: minLow + (i + 0.5) * step,
      size: 0,
    }))
    for (const b of slice) {
      const typical = (b.high + b.low + b.close) / 3
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((typical - minLow) / step)))
      const bucket = buckets[idx]
      if (bucket) bucket.size += Math.max(0, b.volume ?? 0)
    }
    let pocIdx = 0
    for (let i = 1; i < buckets.length; i++) {
      if ((buckets[i]?.size ?? 0) > (buckets[pocIdx]?.size ?? 0)) pocIdx = i
    }
    const pocPrice = buckets[pocIdx]?.price ?? last.close

    const above = buckets
      .filter((b) => b.price > last.close)
      .sort((a, b) => a.price - b.price)
      .slice(0, 8)
    const below = buckets
      .filter((b) => b.price <= last.close)
      .sort((a, b) => b.price - a.price)
      .slice(0, 8)

    // 品种处于阶段新高或新低时补齐延伸阻力/支撑档位，避免单侧为空
    const avgBucketSize =
      buckets.reduce((s, item) => s + item.size, 0) / Math.max(1, buckets.length)
    while (above.length < 5) {
      const anchor = above.at(-1)?.price ?? last.close
      above.push({
        price: anchor + step,
        size: Math.max(1, avgBucketSize * (0.28 - above.length * 0.04)),
      })
    }
    while (below.length < 5) {
      const anchor = below.at(-1)?.price ?? last.close
      const nextPrice = anchor - step
      if (nextPrice <= 0) break
      below.push({
        price: nextPrice,
        size: Math.max(1, avgBucketSize * (0.28 - below.length * 0.04)),
      })
    }

    let cumAsk = 0
    const askWithCum = above.map((b) => {
      cumAsk += b.size
      return { ...b, cumulative: cumAsk, isPoc: Math.abs(b.price - pocPrice) < step * 0.4 }
    })
    let cumBid = 0
    const bidWithCum = below.map((b) => {
      cumBid += b.size
      return { ...b, cumulative: cumBid, isPoc: Math.abs(b.price - pocPrice) < step * 0.4 }
    })
    const maxCum = Math.max(cumAsk, cumBid, 1)

    return {
      asks: askWithCum.reverse().map((r) => ({
        priceKey: r.price.toFixed(6),
        price: r.price,
        size: r.size,
        cumulative: r.cumulative,
        depthPct: Math.min(100, (r.cumulative / maxCum) * 100),
        isPoc: r.isPoc,
      })),
      bids: bidWithCum.map((r) => ({
        priceKey: r.price.toFixed(6),
        price: r.price,
        size: r.size,
        cumulative: r.cumulative,
        depthPct: Math.min(100, (r.cumulative / maxCum) * 100),
        isPoc: r.isPoc,
      })),
      pocPrice,
    }
  })

  const askRows = computed<ReadonlyArray<BookRow>>(() => {
    if (!isLiveDepth.value) return volumeProfileBook.value.asks
    let cum = 0
    const asc = liveAsks.value.slice(0, 10).map(([price, size]) => {
      cum += size
      return { price, size, cumulative: cum }
    })
    const maxCum = Math.max(
      cum,
      liveBids.value.slice(0, 10).reduce((s, [, sz]) => s + sz, 0),
      1,
    )
    return asc.reverse().map((r) => ({
      priceKey: r.price.toFixed(6),
      price: r.price,
      size: r.size,
      cumulative: r.cumulative,
      depthPct: Math.min(100, (r.cumulative / maxCum) * 100),
    }))
  })

  const bidRows = computed<ReadonlyArray<BookRow>>(() => {
    if (!isLiveDepth.value) return volumeProfileBook.value.bids
    let cum = 0
    const desc = liveBids.value.slice(0, 10).map(([price, size]) => {
      cum += size
      return { price, size, cumulative: cum }
    })
    const maxCum = Math.max(
      cum,
      liveAsks.value.slice(0, 10).reduce((s, [, sz]) => s + sz, 0),
      1,
    )
    return desc.map((r) => ({
      priceKey: r.price.toFixed(6),
      price: r.price,
      size: r.size,
      cumulative: r.cumulative,
      depthPct: Math.min(100, (r.cumulative / maxCum) * 100),
    }))
  })

  const bidSharePct = computed(() => {
    if (isLiveDepth.value) {
      const bidSum = bidRows.value.reduce((s, r) => s + r.size, 0)
      const askSum = askRows.value.reduce((s, r) => s + r.size, 0)
      const total = bidSum + askSum
      if (!(total > 0)) return 50
      return Math.round((bidSum / total) * 100)
    }
    const recent = bars.value.slice(-30)
    let buyPressure = 0
    let sellPressure = 0
    for (const b of recent) {
      const vol = Math.max(0, b.volume ?? 0)
      const range = b.high - b.low
      const buyRatio = range > 0 ? (b.close - b.low) / range : b.close >= b.open ? 0.6 : 0.4
      buyPressure += vol * buyRatio
      sellPressure += vol * (1 - buyRatio)
    }
    const total = buyPressure + sellPressure
    if (!(total > 0)) return 50
    return Math.min(95, Math.max(5, Math.round((buyPressure / total) * 100)))
  })
  const askSharePct = computed(() => 100 - bidSharePct.value)

  const spreadLabel = computed(() => {
    if (isLiveDepth.value) {
      const bestBid = liveBids.value[0]?.[0]
      const bestAsk = liveAsks.value[0]?.[0]
      if (bestBid !== undefined && bestAsk !== undefined && bestBid > 0) {
        const diff = bestAsk - bestBid
        const bps = ((diff / bestBid) * 10_000).toFixed(1)
        return `点差 ${formatPrice(diff)} (${bps} bp)`
      }
    }
    const poc = volumeProfileBook.value.pocPrice
    return poc > 0 ? `筹码峰值 POC ${formatPrice(poc)}` : '点击任意行标出水平线'
  })

  // ── 逐笔大单 / 放量异动 ──
  function formatShortTime(ts: number): string {
    const d = new Date(ts)
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const ss = String(d.getSeconds()).padStart(2, '0')
    return hh === '00' && mm === '00' ? `${m}-${day}` : `${hh}:${mm}:${ss}`
  }

  const tapeRows = computed(() => {
    if (liveTrades.value.length > 0) {
      return liveTrades.value.map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        timeText: formatShortTime(t.timestamp),
        price: t.price,
        side: t.side,
        sizeText: formatVolume(t.size),
      }))
    }
    const slice = bars.value.slice(-120)
    if (slice.length < 10) return []
    const out: Array<{
      id: string
      timestamp: number
      timeText: string
      price: number
      side: 'buy' | 'sell'
      sizeText: string
    }> = []
    for (let i = 10; i < slice.length; i++) {
      const cur = slice[i]
      if (!cur) continue
      let sumVol = 0
      for (let j = i - 10; j < i; j++) sumVol += slice[j]?.volume ?? 0
      const avgVol = sumVol / 10
      const ratio = avgVol > 0 ? (cur.volume ?? 0) / avgVol : 0
      if (ratio >= 1.55) {
        const side: 'buy' | 'sell' = cur.close >= cur.open ? 'buy' : 'sell'
        out.push({
          id: String(cur.timestamp),
          timestamp: cur.timestamp,
          timeText: formatShortTime(cur.timestamp),
          price: cur.close,
          side,
          sizeText: `${ratio.toFixed(1)}x · ${formatVolume(cur.volume ?? 0)}`,
        })
      }
    }
    return out.reverse().slice(0, 30)
  })

  // ── 资金流 CVD 计算 ──
  function estimateBarDelta(bar: {
    open: number
    high: number
    low: number
    close: number
    volume?: number
  }): number {
    const vol = bar.volume ?? 0
    const range = bar.high - bar.low
    if (!(range > 0)) return bar.close >= bar.open ? vol * 0.2 : -vol * 0.2
    // 按收盘在高低区间的相对位置估算主动买卖净差 (Close Location Value)
    const clv = (bar.close - bar.low - (bar.high - bar.close)) / range
    return vol * clv
  }

  const deltaSeries = computed(() => {
    const recent = bars.value.slice(-24)
    if (recent.length === 0) return []
    const deltas = recent.map((b) => ({
      timestamp: b.timestamp,
      label: formatShortTime(b.timestamp),
      delta: estimateBarDelta(b),
    }))
    const maxAbs = Math.max(...deltas.map((d) => Math.abs(d.delta)), 1)
    return deltas.reverse().map((d) => ({
      ...d,
      widthPct: Math.max(4, Math.round((Math.abs(d.delta) / maxAbs) * 100)),
    }))
  })

  const cvdSummaryRows = computed(() => {
    const slice = bars.value.slice(-60)
    if (slice.length === 0) return []
    let cumDelta = 0
    let buyVol = 0
    let sellVol = 0
    let pvSum = 0
    let vSum = 0
    for (const b of slice) {
      const d = estimateBarDelta(b)
      cumDelta += d
      const v = b.volume ?? 0
      if (d >= 0) buyVol += v
      else sellVol += v
      pvSum += ((b.high + b.low + b.close) / 3) * v
      vSum += v
    }
    const vwap = vSum > 0 ? pvSum / vSum : lastPrice.value
    const deltaTone = cumDelta > 0 ? 'is-up' : cumDelta < 0 ? 'is-down' : 'is-flat'
    return [
      {
        label: '60 根累计净流 (CVD)',
        value: `${cumDelta >= 0 ? '+' : ''}${formatVolume(cumDelta)}`,
        toneClass: deltaTone,
      },
      { label: '主动买盘成交', value: formatVolume(buyVol), toneClass: 'is-up' },
      { label: '主动卖盘成交', value: formatVolume(sellVol), toneClass: 'is-down' },
      { label: '区间成交均价 (VWAP)', value: formatPrice(vwap), toneClass: '' },
      {
        label: '筹码峰值 (POC)',
        value: formatPrice(volumeProfileBook.value.pocPrice),
        toneClass: '',
      },
    ]
  })

  // ── 交互动作 ──
  function markPriceOnChart(price: number): void {
    const ctrl = props.controller
    if (!ctrl || !Number.isFinite(price) || price <= 0) return
    ctrl.createDrawing({
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price }],
      style: {
        stroke: 'rgb(41, 98, 255)',
        strokeWidth: 1,
        strokeStyle: 'dashed',
      },
    })
    toast.show({ message: `已添加参考价位线 ${formatPrice(price)}` })
  }

  function focusTimestamp(timestamp: number, price: number): void {
    const ctrl = props.controller
    if (!ctrl) return
    const all = bars.value
    const idx = all.findIndex((b) => b.timestamp >= timestamp)
    if (idx >= 0) {
      const from = all[Math.max(0, idx - 25)]?.timestamp ?? timestamp
      const to = all[Math.min(all.length - 1, idx + 25)]?.timestamp ?? timestamp + 60_000
      if (to > from) ctrl.frameTimeRange(from, to)
    } else {
      markPriceOnChart(price)
    }
  }

  function formatPrice(val: number): string {
    if (!Number.isFinite(val)) return '—'
    const abs = Math.abs(val)
    if (abs >= 100) return val.toFixed(2)
    if (abs >= 1) return val.toFixed(3)
    return val.toPrecision(4)
  }

  function formatVolume(val: number): string {
    if (!Number.isFinite(val)) return '—'
    const abs = Math.abs(val)
    if (abs >= 1e8) return `${(val / 1e8).toFixed(2)}亿`
    if (abs >= 1e4) return `${(val / 1e4).toFixed(2)}万`
    if (abs >= 100) return val.toFixed(0)
    return val.toFixed(2)
  }
</script>

<style scoped>
  .orderbook-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-surround-background);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .orderbook-panel__badge {
    padding: var(--klc-space-2, 2px) var(--klc-space-6, 6px);
    border-radius: var(--klc-radius-xs, 4px);
    background: var(--klc-color-ui-control-background);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
  }

  .orderbook-panel__badge.is-live {
    color: var(--klc-color-performance-positive);
  }

  .orderbook-panel__tabs {
    flex: 0 0 auto;
    padding-inline: var(--klc-space-12, 12px);
  }

  .orderbook-panel__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }

  .orderbook-imbalance {
    flex: 0 0 auto;
    padding: var(--klc-space-8, 8px) var(--klc-space-12, 12px) var(--klc-space-6, 6px);
  }

  .orderbook-imbalance__labels {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--klc-space-4, 4px);
    font-size: var(--klc-text-label-12-font-size, 11px);
    font-variant-numeric: tabular-nums;
  }

  .orderbook-imbalance__hint {
    color: var(--klc-color-ui-muted);
  }

  .orderbook-imbalance__track {
    display: flex;
    height: 4px;
    overflow: hidden;
    border-radius: var(--klc-radius-full, 9999px);
    background: var(--klc-color-ui-control-background);
  }

  .orderbook-imbalance__bid {
    background: var(--klc-color-performance-positive);
    transition: width var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .orderbook-imbalance__ask {
    background: var(--klc-color-performance-negative);
    transition: width var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .orderbook-columns {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    border-bottom: 1px solid var(--klc-color-border-light);
  }

  .orderbook-columns span:not(:first-child) {
    text-align: right;
  }

  .orderbook-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding-bottom: var(--klc-space-8, 8px);
    overscroll-behavior-y: contain;
  }

  .orderbook-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .orderbook-row {
    position: relative;
    overflow: hidden;
  }

  .orderbook-row__depth {
    position: absolute;
    top: 1px;
    right: 0;
    bottom: 1px;
    z-index: 0;
    pointer-events: none;
    transition: width var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .orderbook-row__depth.is-ask {
    background: color-mix(in srgb, var(--klc-color-performance-negative) 14%, transparent);
  }

  .orderbook-row__depth.is-bid {
    background: color-mix(in srgb, var(--klc-color-performance-positive) 14%, transparent);
  }

  .orderbook-row__btn {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    gap: var(--klc-space-8, 8px);
    width: 100%;
    padding: var(--klc-space-2, 2px) var(--klc-space-12, 12px);
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: 20px;
    text-align: left;
    cursor: pointer;
  }

  .orderbook-row__btn:hover,
  .orderbook-row__btn:focus-visible {
    background: var(--klc-color-ui-hover);
    outline: 0;
  }

  .orderbook-row__price,
  .orderbook-row__num,
  .orderbook-row__time {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .orderbook-row__num {
    text-align: right;
  }

  .orderbook-row__time {
    color: var(--klc-color-ui-muted);
  }

  .orderbook-row__poc {
    margin-left: var(--klc-space-4, 4px);
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 4px);
    background: var(--klc-color-ui-selected);
    color: var(--klc-color-ui-accent);
    font-style: normal;
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .orderbook-spread {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-6, 6px) var(--klc-space-12, 12px);
    border-top: 1px solid var(--klc-color-border-light);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-background);
  }

  .orderbook-spread__last {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-size: var(--klc-text-14-font-size, 14px);
    font-variant-numeric: tabular-nums;
  }

  .orderbook-spread__meta {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .cvd-summary {
    margin: 0;
    padding: var(--klc-space-6, 6px) 0;
    border-bottom: 1px solid var(--klc-color-border-light);
  }

  .cvd-summary__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px);
    line-height: 18px;
  }

  .cvd-summary__key {
    color: var(--klc-color-ui-muted);
  }

  .cvd-summary__val {
    margin: 0;
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
  }

  .cvd-section-header {
    padding: var(--klc-space-8, 8px) var(--klc-space-12, 12px) var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .cvd-bars {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .cvd-bar-row {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) 72px;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-2, 2px) var(--klc-space-12, 12px);
    line-height: 18px;
  }

  .cvd-bar-row__time,
  .cvd-bar-row__val {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .cvd-bar-row__time {
    color: var(--klc-color-ui-muted);
  }

  .cvd-bar-row__val {
    text-align: right;
  }

  .cvd-bar-row__track {
    height: 6px;
    border-radius: var(--klc-radius-xs, 4px);
    background: var(--klc-color-ui-control-background);
    overflow: hidden;
  }

  .cvd-bar-row__fill {
    height: 100%;
    border-radius: var(--klc-radius-xs, 4px);
  }

  .cvd-bar-row__fill.is-up {
    background: var(--klc-color-performance-positive);
  }

  .cvd-bar-row__fill.is-down {
    background: var(--klc-color-performance-negative);
  }

  .is-up {
    color: var(--klc-color-performance-positive);
  }

  .is-down {
    color: var(--klc-color-performance-negative);
  }

  .is-flat {
    color: var(--klc-color-performance-neutral);
  }

  .is-muted {
    color: var(--klc-color-ui-muted);
  }
</style>
