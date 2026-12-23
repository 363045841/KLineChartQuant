<!--
  行情数据源的水平列表行：主体列加可选尾部操作列。
  表单字段使用共享 BaseField 纵向排布，本组件只承载 Provider、状态和反馈列表行。
-->
<template>
  <div class="market-data-row" :class="{ 'market-data-row--trailing': hasTrailing }">
    <div class="market-data-row__body">
      <slot />
    </div>
    <div v-if="hasTrailing" class="market-data-row__trailing">
      <slot name="trailing" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, useSlots } from 'vue'

  const slots = useSlots()
  const hasTrailing = computed(() => Boolean(slots.trailing))
</script>

<style scoped>
  .market-data-row {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    column-gap: var(--klc-space-12);
    min-block-size: var(--klc-density-comfortable);
    padding: var(--klc-space-8) var(--base-modal-content-inset);
  }

  .market-data-row--trailing {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .market-data-row__body {
    min-width: 0;
  }

  .market-data-row__trailing {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--klc-space-8);
    min-width: 0;
  }

  /* 行尾文字动作只保留纵向命中区域，尾部不留横向内边距，可见文字才能和开关轨道同边。 */
  .market-data-row__trailing :deep(.base-button--inline) {
    --base-button-padding-block: var(--klc-space-4);
  }
</style>
