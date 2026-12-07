<!-- 左下栏时间范围按钮：K 线视图可用，分时整排置灰；右侧支持前往指定日期与底部面板开关。 -->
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

      <template v-if="canJumpDate">
        <span class="range-presets__divider" aria-hidden="true" />
        <BasePopover label="前往指定日期" placement="top" max-width="268px" @open="onOpenGoTo">
          <template #trigger="{ props: triggerProps, open }">
            <BaseTooltip content="前往指定日期" placement="top" trigger-display="contents">
              <BaseButton
                variant="chip"
                :disabled="disabled"
                :aria-pressed="open"
                aria-label="前往指定日期"
                v-bind="triggerProps"
              >
                <IconTablerCalendarSearch class="range-presets__icon" aria-hidden="true" />
                <span>前往</span>
              </BaseButton>
            </BaseTooltip>
          </template>
          <template #default="{ close }">
            <form class="goto-date" @submit.prevent="submitGoTo(close)">
              <label class="goto-date__label" :for="dateInputId">跳转至历史日期</label>
              <BaseInput
                :id="dateInputId"
                v-model="targetDate"
                placeholder="YYYY-MM-DD"
                autocomplete="off"
              />
              <div class="goto-date__quick" role="group" aria-label="快捷日期">
                <BaseButton
                  v-for="item in QUICK_OFFSETS"
                  :key="item.label"
                  size="sm"
                  variant="chip"
                  @click="pickQuickOffset(item.kind)"
                >
                  {{ item.label }}
                </BaseButton>
              </div>
              <p v-if="jumpError" class="goto-date__error" role="alert">{{ jumpError }}</p>
              <div class="goto-date__actions">
                <BaseButton size="sm" @click="close">取消</BaseButton>
                <BaseButton size="sm" variant="primary" type="submit" :disabled="jumping">
                  {{ jumping ? '定位中…' : '跳转' }}
                </BaseButton>
              </div>
            </form>
          </template>
        </BasePopover>
      </template>
    </div>

    <div v-if="$slots.end" class="range-presets__end">
      <slot name="end" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { CoverageResult } from '@363045841yyt/klinechart-core/controllers'
  import { RANGE_PRESETS } from '@363045841yyt/klinechart-core/controllers'
  import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
  import type { KLineData } from '@363045841yyt/klinechart-core/types/price'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BasePopover from '@vue-src/components/common/overlay/BasePopover.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { computed, ref, toRef, useId } from 'vue'
  import IconTablerCalendarSearch from '~icons/tabler/calendar-search'
  import {
    type RangePresetsController,
    useRangePresets,
  } from '../../composables/chart/useRangePresets.js'

  export type RangePresetNavigableController = RangePresetsController & {
    ensureCoverageFrom?: (fromTs: number) => Promise<CoverageResult>
    frameTimeRange?: (from: number, to: number) => void
    getData?: () => ReadonlyArray<KLineData>
  }

  const ARIA_LABEL = '时间范围'
  const DAY_MS = 86_400_000

  const QUICK_OFFSETS = [
    { kind: '1m', label: '1个月前' },
    { kind: '3m', label: '3个月前' },
    { kind: '6m', label: '半年前' },
    { kind: 'ytd', label: '年初' },
  ] as const

  const props = defineProps<{
    /** 当前图表控制器；未就绪时按钮置灰。 */
    controller: RangePresetNavigableController | null
    /** 当前品种支持的 K 线周期，用于挑选粒度。 */
    supportedPeriods: readonly KLinePeriod[]
  }>()

  const dateInputId = useId()
  const targetDate = ref('')
  const jumpError = ref('')
  const jumping = ref(false)

  const { active, disabled, apply } = useRangePresets(
    toRef(props, 'controller'),
    () => props.supportedPeriods,
  )

  const canJumpDate = computed(() =>
    Boolean(
      props.controller &&
        typeof props.controller.ensureCoverageFrom === 'function' &&
        typeof props.controller.frameTimeRange === 'function' &&
        typeof props.controller.getData === 'function',
    ),
  )

  function formatDateInput(ts: number): string {
    const d = new Date(ts)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  function onOpenGoTo(): void {
    jumpError.value = ''
    if (!targetDate.value) {
      const latestTs = props.controller?.getData?.().at(-1)?.timestamp ?? Date.now()
      targetDate.value = formatDateInput(latestTs - 30 * DAY_MS)
    }
  }

  function pickQuickOffset(kind: (typeof QUICK_OFFSETS)[number]['kind']): void {
    jumpError.value = ''
    const anchor = new Date(props.controller?.getData?.().at(-1)?.timestamp ?? Date.now())
    if (kind === '1m') anchor.setMonth(anchor.getMonth() - 1)
    else if (kind === '3m') anchor.setMonth(anchor.getMonth() - 3)
    else if (kind === '6m') anchor.setMonth(anchor.getMonth() - 6)
    else {
      anchor.setMonth(0, 1)
    }
    targetDate.value = formatDateInput(anchor.getTime())
  }

  function parseDateInput(raw: string): number | null {
    const trimmed = raw.trim()
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed)
    if (!match) return null
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
    const date = new Date(year, month - 1, day, 0, 0, 0, 0)
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null
    }
    return date.getTime()
  }

  async function submitGoTo(close: () => void): Promise<void> {
    const ctrl = props.controller
    if (!ctrl?.ensureCoverageFrom || !ctrl.frameTimeRange || !ctrl.getData) return
    const ts = parseDateInput(targetDate.value)
    if (ts === null) {
      jumpError.value = '请输入有效日期，格式如 2026-06-01'
      return
    }
    jumpError.value = ''
    jumping.value = true
    try {
      await ctrl.ensureCoverageFrom(ts - 15 * DAY_MS)
      const bars = ctrl.getData()
      if (bars.length === 0) {
        jumpError.value = '当前品种暂无可定位的历史数据'
        return
      }
      let idx = bars.findIndex((bar) => bar.timestamp >= ts)
      if (idx < 0) idx = bars.length - 1
      const fromBar = bars[Math.max(0, idx - 20)] ?? bars[0]
      const toBar = bars[Math.min(bars.length - 1, idx + 40)] ?? bars.at(-1)
      if (fromBar && toBar) {
        const toTs =
          toBar.timestamp > fromBar.timestamp ? toBar.timestamp : fromBar.timestamp + DAY_MS
        ctrl.frameTimeRange(fromBar.timestamp, toTs)
      }
      close()
    } catch (err) {
      jumpError.value = err instanceof Error ? err.message : '日期跳转失败'
    } finally {
      jumping.value = false
    }
  }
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
    background: transparent;
    box-sizing: border-box;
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

  .range-presets__divider {
    width: 1px;
    height: 12px;
    margin: 0 var(--klc-space-4, 4px);
    background: var(--klc-color-border-light);
    flex: 0 0 auto;
  }

  .range-presets__icon {
    width: 13px;
    height: 13px;
    flex: 0 0 auto;
  }

  .goto-date {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8, 8px);
    min-width: 228px;
  }

  .goto-date__label {
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 16px;
  }

  .goto-date__quick {
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-4, 4px);
  }

  .goto-date__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
  }

  .goto-date__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--klc-space-4, 4px);
  }
</style>
