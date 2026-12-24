<!-- 概览卡片网格：以容器宽度响应三列、两列与单列布局，供设置概览页共用。 -->
<template>
  <div class="base-overview-grid">
    <div class="base-overview-grid__inner"><slot /></div>
  </div>
</template>

<style scoped>
  .base-overview-grid {
    container-type: inline-size;
    min-inline-size: 0;
  }

  .base-overview-grid__inner {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--klc-space-12);
    min-inline-size: 0;
  }

  @container (max-width: 620px) {
    .base-overview-grid__inner {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @container (max-width: 380px) {
    .base-overview-grid__inner {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
