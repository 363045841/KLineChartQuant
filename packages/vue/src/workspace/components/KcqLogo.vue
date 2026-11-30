<!-- 品牌主标：与规范符号 kcq-symbol-mono.svg 同源，底色与前景由所在容器决定。 -->
<template>
  <svg
    class="kcq-logo"
    viewBox="0 0 256 256"
    aria-hidden="true"
  >
    <g transform="translate(55 51) scale(0.60)">
      <path :d="BRAND_MARK_PATH" />
    </g>
  </svg>
</template>

<script setup lang="ts">
  import { BRAND_MARK_PATH } from '../../brandMark.js'
</script>

<style scoped>
  .kcq-logo {
    display: block;
    width: 100%;
    height: 100%;
    fill: currentColor;
  }
</style>
