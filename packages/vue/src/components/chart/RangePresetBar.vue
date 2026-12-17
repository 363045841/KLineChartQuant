<!-- 左下栏时间范围按钮：K 线视图可用，分时整排置灰；高亮由当前可见窗口派生。 -->
<template>
  <div class="range-presets" role="group" :aria-label="ARIA_LABEL">
    <div class="range-presets__start">
      <BaseButton
        v-for="preset in RANGE_PRESETS"
        :key="preset"
        variant="chip"
        :disabled="disabled"
        :aria-pressed="active === preset"
        @click="apply(preset)"
      >
        {{ preset }}
      </BaseButton>
    </div>
    <div v-if="$slots.end" class="range-presets__end">
      <slot name="end" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { RangePreset } from '@363045841yyt/klinechart-core/controllers'
  import { RANGE_PRESETS } from '@363045841yyt/klinechart-core/controllers'
  import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { toRef } from 'vue'
  import {
    type RangePresetsController,
    useRangePresets,
  } from '../../composables/chart/useRangePresets.js'

  const ARIA_LABEL = '时间范围'

  const props = defineProps<{
    /** 当前图表控制器；未就绪时按钮置灰。 */
    controller: RangePresetsController | null
    /** 当前品种支持的 K 线周期，用于挑选粒度。 */
    supportedPeriods: readonly KLinePeriod[]
  }>()

  const { active, disabled, apply } = useRangePresets(
    toRef(props, 'controller'),
    () => props.supportedPeriods,
  )
</script>

<style scoped>
  .range-presets {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    height: 30px;
    padding: var(--klc-space-4, 4px) var(--klc-space-8, 8px);
    /* 独立卡片下方的按钮行：不画分割线，跟随外壳底色。 */
    background: transparent;
    box-sizing: border-box;
    /* 窄屏放不下时横向滚动，不换行、不挤压 chip。 */
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  .range-presets::-webkit-scrollbar {
    display: none;
  }

  .range-presets__start {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-2, 2px);
  }

  .range-presets__end {
    margin-left: auto;
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }
</style>
