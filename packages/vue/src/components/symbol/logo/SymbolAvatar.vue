<!--
  统一品种圆形标识：优先渲染官方矢量品牌图标（SVG）；在远程图片未解码、离线、无外部品牌标
  或内置 MOCK 品种时，统一渲染本地确定性 DiceBear Glass 毛玻璃渐变圆形 SVG（data URI），
  零外部兜底请求、同品种跨端恒定一致且不向按钮可访问名称注入任何冗余字符。
-->
<template>
  <span
    class="symbol-avatar"
    :class="[`symbol-avatar--${size}`, { 'symbol-avatar--image': imageReady }]"
    aria-hidden="true"
  >
    <img
      v-if="activeUrl"
      ref="imgEl"
      :key="activeUrl"
      class="symbol-avatar__img"
      :class="{
        'symbol-avatar__img--pending': !imageReady,
        'symbol-avatar__img--tv18': isTradingViewSvg,
      }"
      :src="activeUrl"
      alt=""
      :loading="size === 'xs' ? 'eager' : 'lazy'"
      decoding="async"
      referrerpolicy="no-referrer"
      draggable="false"
      @load="onImageLoad()"
      @error="onImageError"
    />
    <img
      v-if="!imageReady"
      class="symbol-avatar__fallback"
      :src="fallbackUrl"
      alt=""
      decoding="async"
      draggable="false"
    />
  </span>
</template>

<script setup lang="ts">
  import { ref, watchEffect } from 'vue'
  import { useSymbolLogo } from './impl/useSymbolLogo.js'
  import type { SymbolAvatarSize, SymbolLogoInput } from './types.js'

  const props = withDefaults(
    defineProps<{
      symbol?: SymbolLogoInput | null
      size?: SymbolAvatarSize
    }>(),
    {
      symbol: null,
      size: 'sm',
    },
  )

  const imgEl = ref<HTMLImageElement | null>(null)
  const { activeUrl, fallbackUrl, imageReady, isTradingViewSvg, onImageLoad, onImageError } =
    useSymbolLogo(() => props.symbol)

  watchEffect(() => {
    const element = imgEl.value
    const url = activeUrl.value
    if (element && url && element.complete && element.naturalWidth > 0) {
      onImageLoad(url)
    }
  })
</script>

<style scoped>
  .symbol-avatar {
    --symbol-avatar-tv-scale: calc(22 / 18);

    position: relative;
    display: inline-grid;
    flex: none;
    place-items: center;
    border-radius: var(--klc-radius-full, 9999px);
    line-height: 1;
    user-select: none;
  }

  .symbol-avatar::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--klc-color-ui-text) 12%, transparent);
    pointer-events: none;
  }

  .symbol-avatar--xs {
    --symbol-avatar-tv-scale: calc(16 / 18);

    width: 16px;
    height: 16px;
  }

  .symbol-avatar--sm {
    --symbol-avatar-tv-scale: calc(22 / 18);

    width: 22px;
    height: 22px;
  }

  .symbol-avatar--md {
    --symbol-avatar-tv-scale: calc(24 / 18);

    width: 24px;
    height: 24px;
  }

  /* 仅在远程品牌图片解码完成后启用容器圆形裁切；本地 DiceBear Glass 已由 SVG viewboxMask 原生圆形裁切。 */
  .symbol-avatar--image {
    overflow: hidden;
    background: var(--klc-color-ui-hover);
  }

  .symbol-avatar__img,
  .symbol-avatar__fallback {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* TradingView 部分 18×18 SVG 未声明 viewBox：从左上角 (0, 0) 以原生 18px 视口精确缩放到容器尺寸，
     显式解除宿主 CSS Reset（如 Tailwind `img { max-width: 100% }`）对 16px 小尺寸下 18px 视口的截断。 */
  .symbol-avatar__img--tv18 {
    position: absolute;
    top: 0;
    left: 0;
    width: 18px;
    height: 18px;
    max-width: none;
    max-height: none;
    object-fit: fill;
    transform: scale(var(--symbol-avatar-tv-scale));
    transform-origin: top left;
  }

  .symbol-avatar__img--pending {
    position: absolute;
    top: 0;
    left: 0;
    opacity: 0;
    pointer-events: none;
  }
</style>
