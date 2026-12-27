<!-- 移动端周期面板：复用 ModalSheet 与 Navigator 分组列表，统一承载周期、复权与时间范围。 -->
<template>
  <ModalSheet
    :open="open"
    label="周期"
    @update:open="emit('update:open', $event)"
  >
    <section class="navigator-group">
      <h3 class="settings-group-title">K 线周期</h3>
      <button
        v-for="option in levelOptions"
        :key="option.value"
        type="button"
        class="navigator-item"
        :aria-pressed="option.value === level ? 'true' : undefined"
        @click="selectLevel(option.value)"
      >
        <component
          :is="levelIcon(option.value)"
          class="navigator-item__icon klc-icon--mono"
          aria-hidden="true"
        />
        <span class="navigator-item__label">{{ option.label }}</span>
        <IconCheck
          v-if="option.value === level"
          class="navigator-item__check klc-icon--mono"
          aria-hidden="true"
        />
      </button>
    </section>

    <section class="navigator-group">
      <h3 class="settings-group-title">复权方式</h3>
      <button
        v-for="option in adjustmentOptions"
        :key="option.value"
        type="button"
        class="navigator-item"
        :aria-pressed="option.value === adjust ? 'true' : undefined"
        @click="selectAdjustment(option.value)"
      >
        <component
          :is="IconAdjustmentsHorizontal"
          class="navigator-item__icon klc-icon--mono"
          aria-hidden="true"
        />
        <span class="navigator-item__label">{{ option.label }}</span>
        <IconCheck
          v-if="option.value === adjust"
          class="navigator-item__check klc-icon--mono"
          aria-hidden="true"
        />
      </button>
    </section>

    <section class="navigator-group">
      <h3 class="settings-group-title">时间范围</h3>
      <button
        v-for="preset in RANGE_PRESETS"
        :key="preset"
        type="button"
        class="navigator-item"
        :disabled="range.disabled.value"
        :aria-pressed="range.active.value === preset ? 'true' : undefined"
        @click="applyRange(preset)"
      >
        <component
          :is="IconCalendarSearch"
          class="navigator-item__icon klc-icon--mono"
          aria-hidden="true"
        />
        <span class="navigator-item__label">{{ preset }}</span>
        <IconCheck
          v-if="range.active.value === preset"
          class="navigator-item__check klc-icon--mono"
          aria-hidden="true"
        />
      </button>
    </section>
  </ModalSheet>
</template>

<script setup lang="ts">
  import type { RangePresetsController } from '@vue-src/composables/chart/useRangePresets.js'
  import { useRangePresets } from '@vue-src/composables/chart/useRangePresets.js'
  import {
    type KLinePeriod,
    KLineAdjustment,
  } from '@363045841yyt/klinechart-core/market-data'
  import { type RangePreset, RANGE_PRESETS } from '@363045841yyt/klinechart-core/controllers'
  import ModalSheet from '@vue-src/components/common/dialog/ModalSheet.vue'
  import { useKLineLevelFavorites } from '@vue-src/composables/chart/useKLineLevelFavorites.js'
  import {
    IconAdjustmentsHorizontal,
    IconCalendarSearch,
    IconCandlestick,
    IconCheck,
    IconClock,
  } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'
  import { computed, toRef } from 'vue'
  import { buildKLineLevelOptions, type KLineLevel } from '@vue-src/components/toolbar/kLineLevel.js'
  import { ADJUSTMENT_OPTIONS } from '@vue-src/components/toolbar/kLineOptions.js'

  const props = withDefaults(
    defineProps<{
      open: boolean
      level: string
      supportedLevels?: ReadonlyArray<KLineLevel>
      adjust: string
      supportedAdjustments?: ReadonlyArray<KLineAdjustment>
      controller: RangePresetsController | null
      supportedPeriods: readonly KLinePeriod[]
    }>(),
    {
      supportedLevels: undefined,
      supportedAdjustments: undefined,
    },
  )

  const emit = defineEmits<{
    'update:open': [open: boolean]
    'select-level': [level: KLineLevel]
    'select-adjust': [adjust: KLineAdjustment]
  }>()

  const levelFavorites = useKLineLevelFavorites()

  const levelOptions = computed(() => {
    const all = buildKLineLevelOptions(
      props.supportedLevels ?? [],
      levelFavorites.favoriteOptions.value,
    )
    if (!props.supportedLevels) return all
    const supported = new Set(props.supportedLevels)
    return all.filter((option) => supported.has(option.value))
  })

  const adjustmentOptions = computed(() => {
    if (!props.supportedAdjustments) return ADJUSTMENT_OPTIONS
    const supported = new Set(props.supportedAdjustments)
    return ADJUSTMENT_OPTIONS.filter((option) => supported.has(option.value))
  })

  const range = useRangePresets(toRef(props, 'controller'), () => props.supportedPeriods)

  /** 周期数据视图用时钟图标，K 线周期统一用蜡烛图标。 */
  function levelIcon(level: KLineLevel): Component {
    return level === 'timeshare' || level === '5daytimeshare' ? IconClock : IconCandlestick
  }

  /** 选择周期后上报并收起面板。 */
  function selectLevel(level: KLineLevel): void {
    emit('select-level', level)
    emit('update:open', false)
  }

  /** 选择复权方式后上报并收起面板。 */
  function selectAdjustment(adjust: KLineAdjustment): void {
    emit('select-adjust', adjust)
    emit('update:open', false)
  }

  /** 应用时间范围并收起面板。 */
  async function applyRange(preset: RangePreset): Promise<void> {
    await range.apply(preset)
    emit('update:open', false)
  }
</script>
