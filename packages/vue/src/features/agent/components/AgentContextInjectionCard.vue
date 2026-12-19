<!--
  上下文注入内容预览：眼睛按钮开一个浮层，展示实际交给 Runtime 的 ContextItem 数组。
  预览是浮层而不是上下文条里的一段：条只装胶囊、高度恒定，定位与 Esc / 点击外部收起由 BasePopover 负责，
  因此不需要把展开态提升到外层，也不会遮挡或挤压时间线。
-->
<template>
  <BasePopover
    v-if="contextItems.length"
    :label="text.injectedKLineBars"
    placement="top"
    role="dialog"
    max-width="min(560px, calc(100vw - 24px))"
  >
    <template #trigger="{ props: triggerProps }">
      <BaseIconButton
        v-bind="triggerBindings(triggerProps)"
        :ref="(instance) => bindTrigger(instance, triggerProps)"
        class="injection-card__trigger agent-raised-surface"
        :label="text.injectedKLineBars"
      >
        <IconEye aria-hidden="true" />
      </BaseIconButton>
    </template>
    <p class="injection-card__caption">
      {{ text.injectedKLineBars }} · {{ contextItems.length }} {{ text.injectedKLineBarsCount }}
    </p>
    <pre class="injection-card__data">{{ preview }}</pre>
  </BasePopover>
</template>

<script setup lang="ts">
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BasePopover from '@vue-src/components/common/overlay/BasePopover.vue'
  import { IconEye } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import type { AgentContextItem } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import './agent-surface.css'

  const props = defineProps<{
    contextItems: ReadonlyArray<AgentContextItem>
    locale: AgentLocale
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  // 直接预览传给 Runtime 的完整 ContextItem 数组，避免 UI 投影与实际注入不一致。
  const preview = computed(() => JSON.stringify(props.contextItems, null, 2))

  type TriggerBindings = Record<string, unknown>

  /** 去掉 BasePopover 绑在原生元素上的 ref，改由 BaseIconButton 暴露的按钮元素承接。 */
  function triggerBindings(triggerProps: TriggerBindings): TriggerBindings {
    const { ref: _ref, ...bindings } = triggerProps
    return bindings
  }

  /** BasePopover 需要真实触发元素定位与回焦；把组件实例暴露的 el 交给它的 ref 回调。 */
  function bindTrigger(instance: unknown, triggerProps: TriggerBindings): void {
    const exposed =
      typeof instance === 'object' && instance !== null ? Reflect.get(instance, 'el') : undefined
    const element = exposed instanceof HTMLElement ? exposed : null
    const callback = triggerProps.ref
    if (typeof callback === 'function') Reflect.apply(callback, undefined, [element])
  }
</script>

<style scoped>
  .injection-card__trigger {
    --base-icon-button-size: var(--agent-chip-height, 26px);
    --base-icon-button-radius: var(--agent-control-radius, var(--klc-radius-md, 8px));
    --base-icon-button-background: var(--klc-color-ui-card);
    --base-icon-button-color: var(--klc-color-ui-muted);
  }

  /* 展开态在卡片底上叠一层，不直接换 background：条本身透明，换成半透明色会露出下面的时间线。 */
  .injection-card__trigger[aria-expanded='true'] {
    background-image: linear-gradient(var(--klc-color-ui-hover), var(--klc-color-ui-hover));
  }

  .injection-card__caption {
    margin: 0 0 var(--klc-space-8, 8px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  /* 表面与滚动都由浮层本体（popover-surface）负责，这里只是内容排版。 */
  .injection-card__data {
    min-width: 0;
    margin: 0;
    color: var(--klc-color-ui-text-soft);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-11-mono-font-size, 11px);
    font-weight: var(--klc-font-weight-mono);
    line-height: var(--klc-text-11-mono-line-height, 16px);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
