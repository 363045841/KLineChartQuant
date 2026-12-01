<!--
  图表警报参考线：只负责把已投影的价格画成虚线与标签。
  - 标签是图表之上的交互面，按下即截断指针，图表不会因此开始平移或双击重置；
  - 关闭按钮只上报规则 ID，规则的启停由警报服务持有，这里不改任何业务状态。
-->
<template>
  <div class="alert-lines">
    <div
      v-for="line in lines"
      :key="line.key"
      class="alert-lines__row"
      :style="{ top: `${line.top}px` }"
    >
      <span class="alert-lines__dash" aria-hidden="true"></span>

      <span class="alert-lines__chip" @pointerdown.stop @dblclick.stop>
        <IconTablerBell class="alert-lines__icon" aria-hidden="true" />
        <span class="alert-lines__price">{{ line.priceText }}</span>
        <span v-if="line.condition" class="alert-lines__condition">{{ line.condition }}</span>
        <BaseIconButton
          class="alert-lines__close"
          size="xs"
          :label="`关闭警报 ${line.priceText} ${line.condition}`"
          @click.stop="emit('disable', line.ruleId)"
        >
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { AlertRuleId } from '@363045841yyt/klinechart-core/controllers'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import type { ChartAlertLine } from '@vue-src/composables/alerts/useChartAlerts.js'
  import IconTablerBell from '~icons/tabler/bell'
  import IconTablerX from '~icons/tabler/x'

  defineProps<{ lines: readonly ChartAlertLine[] }>()
  const emit = defineEmits<{ disable: [id: AlertRuleId] }>()
</script>

<style scoped>
  .alert-lines {
    position: absolute;
    inset: 0;
    z-index: 3;
    pointer-events: none;
  }

  /* 每条参考线是零高度行：虚线画在行上，标签以行为中线垂直居中。 */
  .alert-lines__row {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
  }

  .alert-lines__dash {
    position: absolute;
    right: 0;
    left: 0;
    top: 0;
    border-top: 1px dashed var(--klc-color-ui-accent);
  }

  .alert-lines__chip {
    position: absolute;
    top: 0;
    left: var(--klc-space-8);
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    height: var(--klc-space-24);
    padding: 0 var(--klc-space-4) 0 var(--klc-space-8);
    border: 1px solid var(--klc-color-ui-accent);
    border-radius: var(--klc-radius-sm);
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    transform: translateY(-50%);
    pointer-events: auto;
  }

  .alert-lines__icon {
    width: 12px;
    height: 12px;
    flex: none;
    color: var(--klc-color-ui-accent);
  }

  .alert-lines__price {
    color: var(--klc-color-ui-text);
  }

  .alert-lines__condition {
    min-width: 0;
    overflow: hidden;
    color: var(--klc-color-ui-text-soft);
    text-overflow: ellipsis;
  }

  .alert-lines__close {
    --base-icon-button-icon-size: 12px;
  }
</style>
