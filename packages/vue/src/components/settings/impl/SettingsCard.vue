<!-- 设置页的行容器，统一边框和相邻字段分隔线。 -->
<template>
  <div class="settings-card"><slot /></div>
</template>

<style scoped>
  .settings-card {
    --settings-row-inset: var(--klc-space-12);

    min-width: 0;
    container-type: inline-size;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md);
    background: color-mix(in srgb, var(--klc-color-ui-input) 35%, var(--klc-color-ui-surface));
  }

  .settings-card > :slotted(*) + :slotted(*) {
    border-top: 1px solid var(--klc-color-ui-border);
  }

  @media (max-width: 640px) {
    .settings-card {
      --settings-row-inset: var(--klc-space-8);
    }
  }
</style>
