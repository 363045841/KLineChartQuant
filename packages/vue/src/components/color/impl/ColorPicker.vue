<!-- 公共取色器：可拖动色板、常用 Token 色块和屏幕取色。 -->
<template>
  <button
    ref="triggerRef"
    type="button"
    class="color-picker__trigger"
    :aria-label="label"
    aria-haspopup="dialog"
    :disabled="disabled"
    v-bind="triggerBindings"
    @click="onTriggerClick"
    @keydown.escape.stop="close(true)"
  >
    <span
      class="color-picker__preview"
      :style="{ backgroundColor: colorPreview(modelValue) }"
    ></span>
  </button>
  <Teleport :to="teleportTarget">
    <section
      ref="panelRef"
      v-bind="panelAttributes"
      class="color-picker__panel klc-overlay"
      :style="panelStyle"
      role="dialog"
      :aria-label="`${label}选择器`"
      @keydown.escape.stop.prevent="close(true)"
      @keydown.delete.stop
    >
      <template v-if="isOpen">
        <div class="color-picker__heading">常用颜色</div>
        <div class="color-picker__grid" role="group" aria-label="常用颜色">
          <BaseTooltip
            v-for="color in commonColors"
            :key="color.token"
            :content="color.label"
            placement="top"
            trigger-display="contents"
          >
            <button
              type="button"
              class="color-picker__swatch"
              :style="{ backgroundColor: colorPreview(color.token) }"
              :aria-label="color.label"
              @click="selectCommon(color.token, $event)"
            ></button>
          </BaseTooltip>
        </div>
        <template v-if="customColors.length">
          <div class="color-picker__heading">自定义颜色</div>
          <div class="color-picker__grid" role="group" aria-label="自定义颜色">
            <BaseTooltip
              v-for="color in customColors"
              :key="color"
              :content="color"
              placement="top"
              trigger-display="contents"
            >
              <button
                type="button"
                class="color-picker__swatch"
                :style="{ backgroundColor: color }"
                :aria-label="color"
                :aria-pressed="modelValue === color"
                @click="select(color)"
              ></button>
            </BaseTooltip>
          </div>
        </template>
        <div
          class="color-picker__plane"
          :style="{ backgroundColor: hueColor }"
          tabindex="0"
          role="group"
          :aria-label="`饱和度 ${Math.round(color.saturation * 100)}%，明度 ${Math.round(color.brightness * 100)}%，使用方向键调整`"
          @pointerdown="moveOnPlane"
          @pointermove="moveOnPlane"
          @pointerup="endPlaneDrag"
          @pointercancel="endPlaneDrag"
          @keydown="onPlaneKey"
        >
          <span class="color-picker__cursor" :style="cursorStyle" aria-hidden="true"></span>
        </div>
        <label class="color-picker__slider-row">
          <span>色相</span>
          <input class="color-picker__hue" type="range" min="0" max="360" step="1" :value="color.hue" aria-label="色相" @input="onSliderInput($event, 'hue')" />
        </label>
        <label class="color-picker__slider-row">
          <span>透明度</span>
          <input class="color-picker__alpha" type="range" min="0" max="1" step="0.01" :value="color.alpha" :style="{ '--picker-opaque': opaqueColor }" aria-label="透明度" @input="onSliderInput($event, 'alpha')" />
        </label>
        <form class="color-picker__entry" @submit.prevent="addColor(draft)">
          <input v-model="draft" type="text" aria-label="颜色值" :aria-invalid="invalid" spellcheck="false" @input="invalid = false" @change="onDraftChange" />
          <button type="submit" class="color-picker__action">确认</button>
        </form>
        <p v-if="invalid" class="color-picker__message" role="alert">请输入有效的颜色值</p>
        <div class="color-picker__actions">
          <button v-if="eyeDropper" type="button" class="color-picker__action" :disabled="picking" @click="pickScreen">屏幕取色</button>
        </div>
        <p v-if="screenError" class="color-picker__message" role="status">{{ screenError }}</p>
      </template>
    </section>
  </Teleport>
</template>

<script setup lang="ts">
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import type { ColorPickerProps } from '../types.js'
  import { useColorPicker } from './useColorPicker.js'

  const props = withDefaults(defineProps<ColorPickerProps>(), {
    disabled: false,
    preserveTokens: true,
  })
  const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
  const {
    triggerRef,
    panelRef,
    isOpen,
    draft,
    invalid,
    picking,
    color,
    hueColor,
    opaqueColor,
    cursorStyle,
    teleportTarget,
    panelStyle,
    panelAttributes,
    triggerBindings,
    onTriggerClick,
    commonColors,
    customColors,
    colorPreview,
    eyeDropper,
    screenError,
    close,
    select,
    selectCommon,
    addColor,
    moveOnPlane,
    endPlaneDrag,
    onPlaneKey,
    onSliderInput,
    onDraftChange,
    pickScreen,
  } = useColorPicker(props, (color) => emit('update:modelValue', color))
</script>

<style scoped>
  /* 触发器只做 24px 命中区，色块本体 18px，与线宽/线型触发器等高。 */
  .color-picker__trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: var(--klc-radius-xs, 4px);
    background: transparent;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .color-picker__trigger:hover {
    background: var(--klc-color-ui-hover);
  }
  /* 色块用内描边代替外框，浅色图元也能看清边界。 */
  .color-picker__preview {
    width: 18px;
    height: 18px;
    border-radius: 4px;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--klc-color-ui-border) 80%, transparent);
  }
  .color-picker__panel {
    box-sizing: border-box;
    width: 248px;
    max-width: calc(100vw - 16px);
    overflow: auto;
    padding: 14px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 10px;
    background: var(--klc-color-floating-surface);
    color: var(--klc-color-ui-text);
    box-shadow: var(--klc-elevation-2, 0 4px 16px rgb(0 0 0 / 0.14));
    font-size: 12px;
  }
  .color-picker__heading {
    margin-bottom: 8px;
    color: var(--klc-color-ui-muted);
  }
  .color-picker__plane {
    position: relative;
    height: 150px;
    margin-bottom: 12px;
    border-radius: 6px;
    background-image:
      linear-gradient(to top, var(--klc-color-picker-black), transparent),
      linear-gradient(to right, var(--klc-color-picker-white), transparent);
    cursor: crosshair;
    touch-action: none;
  }
  .color-picker__cursor {
    position: absolute;
    box-sizing: border-box;
    width: 12px;
    height: 12px;
    border: 2px solid var(--klc-color-picker-white);
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--klc-color-picker-black);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .color-picker__slider-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    color: var(--klc-color-ui-muted);
  }
  .color-picker__slider-row span { width: 36px; flex-shrink: 0; }
  .color-picker__slider-row input {
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 10px;
    margin: 0;
    border-radius: 5px;
    cursor: pointer;
    touch-action: none;
  }
  .color-picker__hue { background: var(--klc-color-picker-spectrum); }
  .color-picker__alpha {
    background: linear-gradient(to right, transparent, var(--picker-opaque)), var(--klc-color-ui-border);
  }
  .color-picker__slider-row input::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    border: 2px solid var(--klc-color-picker-white);
    border-radius: 50%;
    background: transparent;
    box-shadow: 0 0 0 1px var(--klc-color-picker-black);
  }
  .color-picker__slider-row input::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border: 2px solid var(--klc-color-picker-white);
    border-radius: 50%;
    background: transparent;
    box-shadow: 0 0 0 1px var(--klc-color-picker-black);
  }
  .color-picker__grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }
  .color-picker__swatch {
    height: 28px;
    padding: 0;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 5px;
    cursor: pointer;
  }
  .color-picker__entry, .color-picker__actions {
    display: flex;
    gap: 8px;
  }
  .color-picker__entry input {
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    padding: 6px 8px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 5px;
    background: var(--klc-color-ui-input);
    color: var(--klc-color-ui-text);
    font: inherit;
    /* 聚焦不画边框或焦点环，光标即提示。 */
    outline: none;
  }
  .color-picker__actions { margin-top: 10px; }
  .color-picker__action {
    flex-shrink: 0;
    padding: 6px 8px;
    border: none;
    border-radius: 5px;
    background: var(--klc-color-ui-control-background);
    color: var(--klc-color-ui-text);
    font: inherit;
    cursor: pointer;
  }
  .color-picker__trigger:hover, .color-picker__action:hover {
    background: var(--klc-color-ui-hover);
  }
  button:focus-visible,
  .color-picker__slider-row input:focus-visible,
  .color-picker__plane:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }
  button:disabled { cursor: default; opacity: 0.5; }
  .color-picker__message { margin: 8px 0 0; color: var(--klc-color-ui-muted); }
</style>
