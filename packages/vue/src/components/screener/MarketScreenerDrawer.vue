<!--
  跨市场标的筛选器与 d3-hierarchy 正交矩形树图（Squarified Treemap）热力图：
  - 消费 Core MarketScreenerSource 契约，支持沪深 / 加密 / 美股多因子筛选与实时批量水合；
  - 热力图使用 d3-hierarchy (treemapSquarify) 计算二维市值面积排布，点击任意行或色块一键切图。
-->
<template>
  <section
    class="market-screener"
    aria-label="跨市场标的筛选器与板块热图"
    :style="{ height: `${drawerHeight}px` }"
  >
    <div
      class="market-screener__resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label="调整筛选器抽屉高度"
      @pointerdown="startResize"
    />

    <header class="market-screener__bar">
      <div class="market-screener__pools" role="tablist" aria-label="市场资产池">
        <button
          v-for="pool in SCREENER_ASSET_POOLS"
          :key="pool.id"
          type="button"
          class="screener-pool-tab"
          :class="{ 'is-active': activePool === pool.id }"
          role="tab"
          :aria-label="pool.ariaLabel"
          :aria-selected="activePool === pool.id"
          @click="activePool = pool.id"
        >
          <img
            class="screener-pool-tab__badge"
            :src="pool.badgeUrl"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            referrerpolicy="no-referrer"
          />
          <span>{{ pool.label }}</span>
        </button>
      </div>

      <div class="screener-view-toggle" role="tablist" aria-label="筛选器视图切换">
        <BaseTooltip content="多因子筛选列表" placement="top">
          <button
            type="button"
            class="screener-view-btn"
            :class="{ 'is-active': activeView === 'table' }"
            role="tab"
            aria-label="多因子筛选"
            :aria-selected="activeView === 'table'"
            @click="switchView('table')"
          >
            <IconTablerListDetails aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip content="板块市值热力图 (Squarified Treemap)" placement="top">
          <button
            type="button"
            class="screener-view-btn"
            :class="{ 'is-active': activeView === 'heatmap' }"
            role="tab"
            aria-label="板块市值热图"
            :aria-selected="activeView === 'heatmap'"
            @click="switchView('heatmap')"
          >
            <IconTablerChartTreemap aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>

      <div v-if="activeView === 'table'" class="market-screener__filters" role="group" aria-label="多因子快捷条件">
        <button
          v-for="preset in SCREENER_FACTOR_PRESETS"
          :key="preset.id"
          type="button"
          class="screener-factor-chip"
          :class="{ 'is-active': activeFactor === preset.id }"
          :aria-label="preset.ariaLabel"
          :aria-pressed="activeFactor === preset.id"
          @click="activeFactor = preset.id"
        >
          <IconTablerFlame v-if="preset.id === 'breakout'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerTrendingDown v-else-if="preset.id === 'oversold'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerTrendingUp v-else-if="preset.id === 'bullish'" class="screener-factor-chip__icon" aria-hidden="true" />
          <IconTablerBolt v-else-if="preset.id === 'leaders'" class="screener-factor-chip__icon" aria-hidden="true" />
          <span>{{ preset.label }}</span>
        </button>
      </div>

      <div v-else class="treemap-legend" aria-label="涨跌幅色阶图例">
        <span class="treemap-legend__label">-3%</span>
        <span class="treemap-legend__swatch is-down-3" />
        <span class="treemap-legend__swatch is-down-2" />
        <span class="treemap-legend__swatch is-down-1" />
        <span class="treemap-legend__swatch is-flat" />
        <span class="treemap-legend__swatch is-up-1" />
        <span class="treemap-legend__swatch is-up-2" />
        <span class="treemap-legend__swatch is-up-3" />
        <span class="treemap-legend__label">+3%</span>
      </div>

      <div class="market-screener__actions">
        <div class="market-screener__search">
          <BaseInput
            v-model="keyword"
            placeholder="搜索代码 / 板块"
            aria-label="过滤筛选结果"
          />
        </div>
        <BaseTooltip content="刷新实时多因子指标" placement="top">
          <BaseIconButton
            label="刷新行情快照"
            :disabled="hydrating"
            @click="hydratePool(activePool, true)"
          >
            <IconTablerRefresh aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
        <BaseIconButton label="收起筛选器" @click="emit('close')">
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </div>
    </header>

    <div
      v-if="activeView === 'table'"
      class="market-screener__body"
      @pointerenter="onBodyPointerEnter"
      @pointerleave="onBodyPointerLeave"
    >
      <table v-if="filteredRows.length > 0" class="screener-table">
        <thead>
          <tr>
            <th>标的</th>
            <th>板块</th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('price')">
                <span>最新价</span>
                <span v-if="sortKey === 'price'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('changePct')">
                <span>涨跌幅</span>
                <span v-if="sortKey === 'changePct'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('turnoverScore')">
                <span>成交额</span>
                <span v-if="sortKey === 'turnoverScore'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('rsi14')">
                <span>RSI(14)</span>
                <span v-if="sortKey === 'rsi14'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-num">
              <button type="button" class="screener-sort" @click="toggleSort('ma20DevPct')">
                <span>MA20 偏离</span>
                <span v-if="sortKey === 'ma20DevPct'">{{ sortAsc ? '↑' : '↓' }}</span>
              </button>
            </th>
            <th class="is-spark">20 柱趋势</th>
            <th>信号</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in filteredRows"
            :key="row.id"
            class="screener-row"
            :class="{
              'is-selected': activeSymbol === row.symbol,
              'is-switching': pendingSymbol === row.symbol,
            }"
            tabindex="0"
            role="button"
            :aria-busy="pendingSymbol === row.symbol || undefined"
            :aria-label="`切换图表至 ${row.name} (${row.symbol})`"
            @pointerenter="schedulePrefetch(row)"
            @focus="schedulePrefetch(row)"
            @click="selectRow(row)"
            @keydown.enter.prevent="selectRow(row)"
          >
            <td>
              <div class="screener-ident">
                <SymbolAvatar :symbol="toScreenerLogoInput(row)" size="sm" />
                <span class="screener-ident__name">{{ row.shortName }}</span>
                <span
                  class="screener-ident__sub"
                  :class="{ 'is-code': row.shortName !== row.symbol }"
                >
                  {{ row.shortName === row.symbol ? row.name : row.symbol }}
                </span>
                <IconTablerLoader2
                  v-if="pendingSymbol === row.symbol"
                  class="screener-ident__spinner"
                  aria-hidden="true"
                />
              </div>
            </td>
            <td class="screener-sector-cell">{{ row.sector }}</td>
            <td class="is-num">{{ formatScreenerPrice(row.price) }}</td>
            <td class="is-num" :class="screenerToneClass(row.changePct)">
              {{ row.changePct >= 0 ? '+' : '' }}{{ row.changePct.toFixed(2) }}%
            </td>
            <td class="is-num">{{ row.turnoverLabel }}</td>
            <td class="is-num">{{ row.rsi14.toFixed(1) }}</td>
            <td class="is-num" :class="screenerToneClass(row.ma20DevPct)">
              {{ row.ma20DevPct >= 0 ? '+' : '' }}{{ row.ma20DevPct.toFixed(2) }}%
            </td>
            <td class="is-spark">
              <svg class="screener-spark" viewBox="0 0 80 22" preserveAspectRatio="none" aria-hidden="true">
                <polyline
                  :points="formatSparklinePoints(row.sparkline)"
                  fill="none"
                  :stroke="row.changePct >= 0 ? 'var(--klc-color-performance-positive, var(--klc-color-ui-accent))' : 'var(--klc-color-performance-negative, var(--klc-color-ui-danger-text))'"
                  stroke-width="1.5"
                />
              </svg>
            </td>
            <td>
              <span class="screener-rating" :class="`is-${row.ratingTone}`">
                <IconTablerArrowUpRight v-if="row.ratingTone === 'bull'" class="screener-rating__icon" aria-hidden="true" />
                <IconTablerArrowDownRight v-else-if="row.ratingTone === 'bear'" class="screener-rating__icon" aria-hidden="true" />
                <IconTablerMinus v-else class="screener-rating__icon" aria-hidden="true" />
                <span>{{ row.ratingLabel }}</span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else class="market-screener__empty">
        暂无匹配当前多因子过滤条件的标的，请切换条件或清空搜索词。
      </div>
    </div>

    <div ref="heatmapHostRef" v-else class="treemap-stage">
      <template v-if="treemapLayout.leaves.length > 0">
        <div
          v-for="sec in treemapLayout.sectors"
          :key="sec.sector"
          class="treemap-sector-head"
          :style="{
            transform: `translate(${sec.x}px, ${sec.y}px)`,
            width: `${sec.w}px`,
          }"
        >
          <span v-if="sec.w >= 72" class="treemap-sector-head__name">{{ sec.sector }} ›</span>
          <span
            v-if="sec.w >= 118"
            class="treemap-sector-head__chg"
            :class="screenerToneClass(sec.avgChangePct)"
          >
            {{ sec.avgChangePct >= 0 ? '+' : '' }}{{ sec.avgChangePct.toFixed(2) }}%
          </span>
        </div>

        <button
          v-for="cell in treemapLayout.leaves"
          :key="cell.row.id"
          type="button"
          class="treemap-cell"
          :class="[
            screenerHeatmapBandClass(cell.row.changePct),
            {
              'is-selected': activeSymbol === cell.row.symbol,
              'is-switching': pendingSymbol === cell.row.symbol,
            },
          ]"
          :style="{
            transform: `translate(${cell.x}px, ${cell.y}px)`,
            width: `${cell.w}px`,
            height: `${cell.h}px`,
          }"
          :title="`${cell.row.shortName} (${cell.row.symbol}) · 最新 ${formatScreenerPrice(cell.row.price)} · ${cell.row.changePct >= 0 ? '+' : ''}${cell.row.changePct.toFixed(2)}% · 成交 ${cell.row.turnoverLabel}`"
          :aria-label="`${cell.row.shortName} (${cell.row.symbol}) ${cell.row.changePct >= 0 ? '+' : ''}${cell.row.changePct.toFixed(2)}%`"
          @pointerenter="schedulePrefetch(cell.row)"
          @focus="schedulePrefetch(cell.row)"
          @click="selectRow(cell.row)"
        >
          <SymbolAvatar
            v-if="cell.lod === 'xl' || cell.lod === 'lg'"
            class="treemap-cell__avatar"
            :symbol="toScreenerLogoInput(cell.row)"
            :size="cell.lod === 'xl' ? 'md' : 'xs'"
          />
          <span v-if="cell.lod !== 'dot'" class="treemap-cell__label">
            {{ cell.displayTitle }}
          </span>
          <span
            v-if="cell.lod === 'xl' || cell.lod === 'lg' || cell.lod === 'md'"
            class="treemap-cell__chg"
          >
            {{ cell.row.changePct >= 0 ? '+' : '' }}{{ cell.row.changePct.toFixed(2) }}%
          </span>
          <span v-if="cell.lod === 'xl'" class="treemap-cell__sub">
            {{ cell.row.turnoverLabel }}
          </span>
        </button>
      </template>
      <div v-else class="market-screener__empty">
        暂无匹配搜索词的板块热图成分股。
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { MarketRuntime } from '@363045841yyt/klinechart-core'
  import type { MarketScreenerSource } from '@363045841yyt/klinechart-core/market-data'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SymbolAvatar from '@vue-src/components/symbol/logo/SymbolAvatar.vue'
  import {
    formatScreenerPrice,
    formatSparklinePoints,
    SCREENER_ASSET_POOLS,
    SCREENER_FACTOR_PRESETS,
    screenerHeatmapBandClass,
    screenerToneClass,
    toScreenerLogoInput,
    useMarketScreener,
  } from '@vue-src/composables/market/useMarketScreener.js'
  import type { SearchableSymbol } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import IconTablerArrowDownRight from '~icons/tabler/arrow-down-right'
  import IconTablerArrowUpRight from '~icons/tabler/arrow-up-right'
  import IconTablerBolt from '~icons/tabler/bolt'
  import IconTablerChartTreemap from '~icons/tabler/chart-treemap'
  import IconTablerFlame from '~icons/tabler/flame'
  import IconTablerListDetails from '~icons/tabler/list-details'
  import IconTablerLoader2 from '~icons/tabler/loader-2'
  import IconTablerMinus from '~icons/tabler/minus'
  import IconTablerRefresh from '~icons/tabler/refresh'
  import IconTablerTrendingDown from '~icons/tabler/trending-down'
  import IconTablerTrendingUp from '~icons/tabler/trending-up'
  import IconTablerX from '~icons/tabler/x'

  const props = defineProps<{
    runtime: MarketRuntime | null
    source?: MarketScreenerSource
    activeSymbol?: string
    pendingSymbol?: string | null
    activePeriod?: string
    activeAdjust?: string
  }>()

  const emit = defineEmits<{
    close: []
    'select-symbol': [item: SearchableSymbol]
  }>()

  const {
    drawerHeight,
    activePool,
    activeView,
    activeFactor,
    keyword,
    sortKey,
    sortAsc,
    hydrating,
    heatmapHostRef,
    filteredRows,
    treemapLayout,
    hydratePool,
    switchView,
    toggleSort,
    onBodyPointerEnter,
    onBodyPointerLeave,
    schedulePrefetch,
    selectRow,
    startResize,
  } = useMarketScreener(props, (instrument) => emit('select-symbol', instrument))
</script>

<style scoped>
  .market-screener {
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

  .market-screener__resize {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: var(--klc-space-6, 6px);
    z-index: var(--klc-z-index-sticky);
    cursor: ns-resize;
  }

  .market-screener__bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    height: 36px;
    padding: 0 var(--klc-space-8, 8px) 0 var(--klc-space-10, 10px);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-surround-background);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .market-screener__bar::-webkit-scrollbar {
    display: none;
  }

  .market-screener__pools,
  .market-screener__filters {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }

  .screener-pool-tab {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    height: 26px;
    padding: 0 var(--klc-space-8, 8px);
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    cursor: pointer;
    white-space: nowrap;
  }

  .screener-pool-tab:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .screener-pool-tab.is-active {
    color: var(--klc-color-ui-text);
    border-color: var(--klc-color-border-light);
    background: var(--klc-color-ui-background);
  }

  .screener-pool-tab__badge {
    width: 14px;
    height: 14px;
    border-radius: var(--klc-radius-full, 9999px);
    object-fit: cover;
    flex: 0 0 auto;
  }

  .screener-view-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: var(--klc-space-2, 2px);
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-background);
    flex: 0 0 auto;
  }

  .screener-view-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .screener-view-btn:hover {
    color: var(--klc-color-ui-text);
  }

  .screener-view-btn.is-active {
    color: var(--klc-color-ui-accent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
  }

  .screener-factor-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    height: 24px;
    padding: 0 var(--klc-space-8, 8px);
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-size: var(--klc-text-label-12-font-size, 11px);
    cursor: pointer;
    white-space: nowrap;
  }

  .screener-factor-chip:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .screener-factor-chip.is-active {
    color: var(--klc-color-ui-accent);
    border-color: color-mix(in srgb, var(--klc-color-ui-accent) 36%, transparent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 10%, transparent);
  }

  .screener-factor-chip__icon {
    width: 13px;
    height: 13px;
    flex: 0 0 auto;
  }

  .treemap-legend {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-4, 4px);
    flex: 0 0 auto;
  }

  .treemap-legend__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    font-variant-numeric: tabular-nums;
    padding: 0 var(--klc-space-2, 2px);
  }

  .treemap-legend__swatch {
    width: 14px;
    height: 10px;
    border-radius: var(--klc-radius-xs, 2px);
  }

  .market-screener__actions {
    margin-left: auto;
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-6, 6px);
  }

  .market-screener__search {
    width: 148px;
  }

  .market-screener__body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .screener-table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  .screener-table th,
  .screener-table td {
    padding: var(--klc-space-6, 6px) var(--klc-space-12, 12px);
    border-bottom: 1px solid var(--klc-color-border-light);
    text-align: left;
    white-space: nowrap;
  }

  .screener-table th {
    position: sticky;
    top: 0;
    z-index: var(--klc-z-index-sticky);
    background: var(--klc-color-ui-background);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-table .is-num {
    text-align: right;
  }

  .screener-table .is-spark {
    width: 96px;
  }

  .screener-sort {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .screener-row {
    cursor: pointer;
  }

  .screener-row:hover,
  .screener-row:focus-visible {
    background: var(--klc-color-ui-hover);
    outline: none;
  }

  .screener-row.is-selected {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 10%, transparent);
  }

  .screener-row.is-switching {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
  }

  .screener-ident {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }

  .screener-ident__name {
    color: var(--klc-color-ui-text);
  }

  .screener-ident__sub {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-ident__sub.is-code {
    font-family: var(--klc-font-family-mono);
  }

  .screener-ident__spinner {
    width: 12px;
    height: 12px;
    color: var(--klc-color-ui-accent);
    animation: screener-spin 720ms linear infinite;
  }

  @keyframes screener-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .screener-sector-cell {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .screener-spark {
    display: block;
    width: 80px;
    height: 20px;
  }

  .screener-rating {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-6, 6px);
    border-radius: var(--klc-radius-sm, 4px);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 18px;
  }

  .screener-rating__icon {
    width: 12px;
    height: 12px;
  }

  .screener-rating.is-bull {
    background: color-mix(
      in srgb,
      var(--klc-color-performance-positive, var(--klc-color-ui-accent)) 14%,
      transparent
    );
    color: var(--klc-color-performance-positive, var(--klc-color-ui-accent));
  }

  .screener-rating.is-neutral {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-muted);
  }

  .screener-rating.is-bear {
    background: color-mix(
      in srgb,
      var(--klc-color-performance-negative, var(--klc-color-ui-danger-text)) 14%,
      transparent
    );
    color: var(--klc-color-performance-negative, var(--klc-color-ui-danger-text));
  }

  .is-up {
    color: var(--klc-color-performance-positive, var(--klc-color-ui-accent));
  }

  .is-down {
    color: var(--klc-color-performance-negative, var(--klc-color-ui-danger-text));
  }

  .market-screener__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--klc-color-ui-muted);
    padding: var(--klc-space-16, 16px);
  }

  .treemap-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    background: var(--klc-color-chart-background, var(--klc-color-ui-background));
    overflow: hidden;
    user-select: none;
  }

  .treemap-sector-head {
    position: absolute;
    top: 0;
    left: 0;
    height: 18px;
    display: flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    padding: 0 var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 18px;
    pointer-events: none;
    overflow: hidden;
    white-space: nowrap;
    box-sizing: border-box;
  }

  .treemap-sector-head__name {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .treemap-sector-head__chg {
    font-variant-numeric: tabular-nums;
  }

  .treemap-cell {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-2, 2px);
    padding: var(--klc-space-4, 4px);
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    color: var(--klc-color-crosshair-label-text, var(--klc-color-ui-text));
    font: inherit;
    text-align: center;
    cursor: pointer;
    overflow: hidden;
    box-sizing: border-box;
    font-variant-numeric: tabular-nums;
  }

  .treemap-cell:hover,
  .treemap-cell:focus-visible,
  .treemap-cell.is-selected,
  .treemap-cell.is-switching {
    box-shadow: inset 0 0 0 1.5px var(--klc-color-crosshair-label-text, var(--klc-color-ui-text));
    outline: none;
    z-index: var(--klc-z-index-sticky);
  }

  .treemap-cell__avatar {
    margin-bottom: var(--klc-space-2, 2px);
  }

  .treemap-cell__label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 15px;
  }

  .treemap-cell__chg {
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    opacity: 0.95;
  }

  .treemap-cell__sub {
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 13px;
    opacity: 0.76;
  }

  .is-up-3 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 88%, var(--klc-color-chart-background));
  }

  .is-up-2 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 64%, var(--klc-color-chart-background));
  }

  .is-up-1 {
    background: color-mix(in srgb, var(--klc-color-candle-up-body) 40%, var(--klc-color-chart-background));
  }

  .is-flat {
    background: var(--klc-color-ui-hover);
  }

  .is-down-1 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 40%, var(--klc-color-chart-background));
  }

  .is-down-2 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 64%, var(--klc-color-chart-background));
  }

  .is-down-3 {
    background: color-mix(in srgb, var(--klc-color-candle-down-body) 88%, var(--klc-color-chart-background));
  }
</style>
