<!-- K 线形态与筹码轮廓选择：触发器与菜单项均以几何矢量图标领航，消除纯文字堆叠。 -->
<template>
  <DropMenu :label="settingLabel" :groups="groups" tooltip-placement="bottom" @select="select">
    <template #trigger>
      <svg class="kline-shape-glyph" viewBox="0 0 16 16" aria-hidden="true">
        <template v-if="modelValue === 'hollow-candlestick'">
          <path d="M5 2v2m0 8v2M3.5 4h3v8h-3zM11 3v3m0 5v3M9.5 6h3v5h-3z" fill="none" stroke="currentColor" stroke-width="1.25" />
        </template>
        <template v-else-if="modelValue === 'heikin-ashi'">
          <path d="M4.5 2v12M3 5h3v5H3zM11.5 1.5v13M10 3.5h3v7h-3z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.2" />
        </template>
        <template v-else-if="modelValue === 'renko'">
          <rect x="2" y="9.5" width="3.8" height="3.8" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
          <rect x="6.1" y="5.7" width="3.8" height="3.8" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
          <rect x="10.2" y="2" width="3.8" height="3.8" rx="0.5" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.25" />
        </template>
        <template v-else-if="modelValue === 'line-break'">
          <rect x="2" y="8" width="3.2" height="5" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.2" />
          <rect x="6.4" y="4.5" width="3.2" height="4.5" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.2" />
          <rect x="10.8" y="3" width="3.2" height="7.5" rx="0.4" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.2" />
        </template>
        <template v-else-if="modelValue === 'ohlc-bar' || modelValue === 'high-low'">
          <path d="M5 2v12M2.5 9H5m0-4h2.5M11 3v10M8.5 6H11m0 4h2.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
        </template>
        <template v-else-if="modelValue === 'line'">
          <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </template>
        <template v-else-if="modelValue === 'area'">
          <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3V13.5h-13z" fill="currentColor" fill-opacity="0.22" />
          <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        </template>
        <template v-else>
          <line x1="5" y1="2" x2="5" y2="14" stroke="currentColor" stroke-width="1.25" />
          <rect x="3.4" y="4.5" width="3.2" height="6.5" rx="0.5" fill="currentColor" />
          <line x1="11" y1="2.5" x2="11" y2="13.5" stroke="currentColor" stroke-width="1.25" />
          <rect x="9.4" y="5.5" width="3.2" height="5" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
        </template>
      </svg>
      <span class="selection-menu__value">{{ selectedLabel }}</span>
      <span v-if="volumeProfileMode && volumeProfileMode !== 'off'" class="kline-shape-profile-pill">
        {{ volumeProfileMode.toUpperCase() }}
      </span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>

    <template #item="{ group, item, select: pick }">
      <button
        type="button"
        role="menuitemradio"
        :aria-checked="item.checked"
        :disabled="item.disabled"
        class="drop-menu__item-main"
        @click="pick"
      >
        <svg class="kline-shape-glyph" viewBox="0 0 16 16" aria-hidden="true">
          <template v-if="group.id === PROFILE_MODE_SETTING_KEY">
            <template v-if="item.id === 'off'">
              <circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.65" />
              <line x1="4.5" y1="11.5" x2="11.5" y2="4.5" stroke="currentColor" stroke-width="1.2" opacity="0.65" />
            </template>
            <template v-else-if="item.id === 'tpo'">
              <rect x="2.5" y="3" width="3" height="2.2" rx="0.4" fill="currentColor" />
              <rect x="6.5" y="3" width="3" height="2.2" rx="0.4" fill="currentColor" opacity="0.65" />
              <rect x="2.5" y="6.8" width="3" height="2.2" rx="0.4" fill="currentColor" />
              <rect x="6.5" y="6.8" width="3" height="2.2" rx="0.4" fill="currentColor" />
              <rect x="10.5" y="6.8" width="3" height="2.2" rx="0.4" fill="currentColor" />
              <rect x="2.5" y="10.6" width="3" height="2.2" rx="0.4" fill="currentColor" opacity="0.65" />
            </template>
            <template v-else>
              <rect x="6" y="2.5" width="7.5" height="2.2" rx="0.4" fill="currentColor" opacity="0.55" />
              <rect x="2.5" y="6.8" width="11" height="2.4" rx="0.4" fill="currentColor" />
              <rect x="5" y="11.1" width="8.5" height="2.2" rx="0.4" fill="currentColor" opacity="0.7" />
            </template>
          </template>
          <template v-else-if="item.id === 'hollow-candlestick'">
            <path d="M5 2v2m0 8v2M3.5 4h3v8h-3zM11 3v3m0 5v3M9.5 6h3v5h-3z" fill="none" stroke="currentColor" stroke-width="1.25" />
          </template>
          <template v-else-if="item.id === 'heikin-ashi'">
            <path d="M4.5 2v12M3 5h3v5H3zM11.5 1.5v13M10 3.5h3v7h-3z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.2" />
          </template>
          <template v-else-if="item.id === 'renko'">
            <rect x="2" y="9.5" width="3.8" height="3.8" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
            <rect x="6.1" y="5.7" width="3.8" height="3.8" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
            <rect x="10.2" y="2" width="3.8" height="3.8" rx="0.5" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.25" />
          </template>
          <template v-else-if="item.id === 'line-break'">
            <rect x="2" y="8" width="3.2" height="5" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.2" />
            <rect x="6.4" y="4.5" width="3.2" height="4.5" rx="0.4" fill="none" stroke="currentColor" stroke-width="1.2" />
            <rect x="10.8" y="3" width="3.2" height="7.5" rx="0.4" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.2" />
          </template>
          <template v-else-if="item.id === 'ohlc-bar' || item.id === 'high-low'">
            <path d="M5 2v12M2.5 9H5m0-4h2.5M11 3v10M8.5 6H11m0 4h2.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
          </template>
          <template v-else-if="item.id === 'line'">
            <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </template>
          <template v-else-if="item.id === 'area'">
            <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3V13.5h-13z" fill="currentColor" fill-opacity="0.22" />
            <path d="M1.5 11.5 5.5 7l3.5 2.8 5.5-6.3" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
          </template>
          <template v-else>
            <line x1="5" y1="2" x2="5" y2="14" stroke="currentColor" stroke-width="1.25" />
            <rect x="3.4" y="4.5" width="3.2" height="6.5" rx="0.5" fill="currentColor" />
            <line x1="11" y1="2.5" x2="11" y2="13.5" stroke="currentColor" stroke-width="1.25" />
            <rect x="9.4" y="5.5" width="3.2" height="5" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.25" />
          </template>
        </svg>
        <span>{{ item.label }}</span>
      </button>
    </template>
  </DropMenu>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import { type ChartSettings, DEFAULT_SETTINGS } from '@363045841yyt/klinechart-core/config'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import { computed } from 'vue'
  import IconChevronDown from '~icons/tabler/chevron-down'

  type KLineShape = NonNullable<ChartSettings['klineShape']>
  type ProfileMode = NonNullable<ChartSettings['volumeProfileMode']>
  const props = withDefaults(
    defineProps<{
      modelValue?: KLineShape
      volumeProfileMode?: ProfileMode
      /** 当前品种不支持、需要置灰的形态值（如缺少原始逐笔成交时的足迹图）。 */
      disabledValues?: readonly string[]
    }>(),
    {
      modelValue: 'candlestick',
      volumeProfileMode: 'off',
      disabledValues: () => [],
    },
  )
  const emit = defineEmits<{
    'update:modelValue': [shape: KLineShape]
    'update:volumeProfileMode': [mode: ProfileMode]
  }>()

  const KLINE_SHAPE_SETTING_KEY = 'klineShape'
  const PROFILE_MODE_SETTING_KEY = 'volumeProfileMode'
  const klineShapeSetting = DEFAULT_SETTINGS.find(
    (setting) => setting.key === KLINE_SHAPE_SETTING_KEY,
  )
  const profileModeSetting = DEFAULT_SETTINGS.find(
    (setting) => setting.key === PROFILE_MODE_SETTING_KEY,
  )
  const settingLabel = klineShapeSetting?.label ?? ''
  const options = klineShapeSetting?.options ?? []
  const profileOptions = profileModeSetting?.options ?? []
  const groups = computed<DropMenuGroup[]>(() => [
    {
      id: KLINE_SHAPE_SETTING_KEY,
      label: settingLabel,
      items: options.map((option) => ({
        id: option.value,
        label: option.label,
        disabled: props.disabledValues.includes(option.value),
        checked: option.value === props.modelValue,
        selection: 'radio',
      })),
    },
    ...(profileOptions.length > 0
      ? [
          {
            id: PROFILE_MODE_SETTING_KEY,
            label: profileModeSetting?.label ?? '筹码与市场轮廓',
            items: profileOptions.map((option) => ({
              id: option.value,
              label: option.label,
              checked: option.value === props.volumeProfileMode,
              selection: 'radio' as const,
            })),
          },
        ]
      : []),
  ])
  const selectedLabel = computed(
    () => options.find((option) => option.value === props.modelValue)?.label,
  )
  function select(groupId: string, itemId: string): void {
    if (groupId === PROFILE_MODE_SETTING_KEY) {
      const target = profileOptions.find((option) => option.value === itemId)
      if (target) emit('update:volumeProfileMode', target.value)
      return
    }
    const option = options.find((option) => option.value === itemId)
    if (option) emit('update:modelValue', option.value)
  }
</script>

<style scoped>
  .kline-shape-glyph {
    width: 15px;
    height: 15px;
    flex: 0 0 auto;
    opacity: 0.88;
  }

  .kline-shape-profile-pill {
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 14%, transparent);
    color: var(--klc-color-ui-accent);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 15px;
  }
</style>
