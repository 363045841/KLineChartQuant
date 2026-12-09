<!-- 单条轴列底部的设置入口与快捷按钮：目标轴由所在列决定。 -->
<template>
  <div
    class="pane-axis-settings"
    :class="{ 'is-hovered': hovered }"
    @pointerdown.stop
    @pointerup.stop
    @click.stop
  >
    <BaseTooltip :content="MENU_LABEL" placement="top" trigger-display="contents">
      <button
        v-bind="menu.buttonProps.value"
        type="button"
        class="control-button pane-axis-settings__button"
        :aria-label="MENU_LABEL"
      >
        <IconTablerSettings aria-hidden="true" />
      </button>
    </BaseTooltip>
    <div class="pane-axis-settings__shortcuts">
      <BaseTooltip
        v-for="shortcut in shortcuts"
        :key="shortcut.on"
        :content="shortcut.label"
        placement="top"
      >
        <button
          type="button"
          class="control-button control-button--surface pane-axis-settings__shortcut"
          :aria-label="shortcut.label"
          :aria-pressed="isShortcutSelected(shortcut)"
          @click="selectShortcut(shortcut)"
        >{{ shortcut.text }}</button>
      </BaseTooltip>
    </div>
    <MenuSurface
      v-bind="menu.menuProps.value"
      :label="MENU_LABEL"
      :groups="groups"
      placement="top"
      density="compact"
      keep-open-on-select
      @select="select"
    />
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/control-button.css'

  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuButton } from '@vue-src/components/common/menu/useMenuButton.js'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { useAxisMenu } from '@vue-src/composables/chart/useAxisMenu.js'
  import { IconSettings as IconTablerSettings } from '@vue-src/icons/index.js'
  import { toRef } from 'vue'

  const props = defineProps<{
    controller: ChartController | null
    axisId: string
    /** 指针所在轴列为 true；快捷按钮只跟随这一条轴。 */
    hovered: boolean
  }>()
  const MENU_LABEL = '坐标轴设置'
  const menu = useMenuButton()
  const { groups, select, shortcuts, selectShortcut, isShortcutSelected } = useAxisMenu(
    toRef(() => props.controller),
    () => props.axisId,
  )
</script>

<style scoped>
  .pane-axis-settings {
    /* 宿主给列左边与列宽，本组件贴在该轴带最底部。 */
    position: absolute;
    bottom: 0;
    z-index: 30;
    height: 20px;
    /* 父层整体不接收指针，入口自己恢复，避免挡住上方的悬停快捷按钮。 */
    pointer-events: auto;
  }

  /* 快捷按钮属于当前轴列，和齿轮共用同一条列宽；默认隐藏，悬停或聚焦齿轮时出现。 */
  .pane-axis-settings__shortcuts {
    position: absolute;
    bottom: 22px;
    left: 0;
    right: 0;
    display: flex;
    gap: 2px;
    justify-content: center;
    visibility: hidden;
    pointer-events: none;
  }

  /* visibility 同时把隐藏按钮移出 Tab 顺序；焦点落在齿轮或其按钮上时才可达。 */
  .pane-axis-settings.is-hovered .pane-axis-settings__shortcuts,
  .pane-axis-settings:focus-within .pane-axis-settings__shortcuts {
    visibility: visible;
    pointer-events: auto;
  }

  /* 轴控件按钮共用的文字色与焦点外观；几何由各入口自己声明。 */
  .pane-axis-settings .control-button {
    --control-button-color: var(--klc-color-ui-muted);
    --control-button-focus-outline: 2px solid var(--klc-color-ui-accent);
    --control-button-focus-outline-offset: -2px;
    --control-button-focus-shadow: none;
  }

  /* 表面、hover 与按下态由 control-button--surface 统一提供，这里只声明几何。 */
  .pane-axis-settings__shortcut {
    --control-button-height: 20px;
    --control-button-width: 20px;
    --control-button-inline-padding: 0px;
    --control-button-radius: 4px;
    --control-button-font-size: 12px;
  }

  /* 设置入口沿用共享 button 的透明外观，只把几何压成轴列底部的一格。 */
  .pane-axis-settings__button {
    --control-button-height: 100%;
    --control-button-width: 100%;
    --control-button-inline-padding: 0px;
    --control-button-radius: 0;
    --control-button-active-background: var(--klc-color-ui-hover);
    --control-button-active-color: var(--klc-color-ui-text);
  }

  .pane-axis-settings__button svg {
    width: 14px;
    height: 14px;
  }
</style>
