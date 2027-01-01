<!-- 定义参数弹窗：指标与警报共用通用 SettingsForm，不再手写控件分支。 -->
<template>
  <BaseModal
    :open="visible"
    :title="dialogTitle"
    size="xs"
    @update:open="!$event && emit('close')"
  >
    <template #header-extra>
      <BaseTooltip content="显示/隐藏说明" placement="bottom">
        <BaseToggle
          size="icon-xs"
          :aria-label="'显示或隐藏参数说明'"
          :aria-pressed="showDescription"
          @click="showDescription = !showDescription"
        >
          <IconTablerHelpCircle aria-hidden="true" />
        </BaseToggle>
      </BaseTooltip>
    </template>

    <Transition name="slide">
      <div v-if="showDescription && description" class="definition-description">
        <p>{{ description }}</p>
      </div>
    </Transition>

    <SettingsForm
      class="params-body"
      :fields="visibleParams"
      :values="localValues"
      @update="setValue"
    />
    <slot name="after-params" />

    <template #footer-start>
      <BaseButton variant="link" size="sm" @click="reset">重置</BaseButton>
    </template>
    <template #footer-end>
      <BaseButton variant="link" size="sm" @click="emit('close')">取消</BaseButton>
      <BaseButton variant="link" size="sm" @click="onConfirm">确定</BaseButton>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseToggle from '@vue-src/components/common/button/BaseToggle.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SettingsForm from '@vue-src/components/settings/impl/SettingsForm.vue'
  import { IconHelpCircle as IconTablerHelpCircle } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import type { ParamsDialogProps, ParamValues } from '../types.js'
  import { useParams } from './useParams.js'

  const props = defineProps<ParamsDialogProps>()

  const emit = defineEmits<{
    close: []
    reset: []
    confirm: [values: ParamValues]
  }>()

  /** 弹窗标题统一为「参数设置 · 定义名」。 */
  const dialogTitle = computed(() => `参数设置 · ${props.definitionName}`)

  const { localValues, visibleParams, showDescription, setValue, onReset } = useParams(props)

  function reset(): void {
    onReset()
    emit('reset')
  }

  /** 提交参数草稿并关闭弹窗。 */
  function onConfirm(): void {
    emit('confirm', { ...localValues.value })
  }
</script>

<style scoped>
  .params-body {
    display: flex;
    flex-direction: column;
  }

  .definition-description {
    margin-bottom: var(--klc-space-8);
    margin-inline: var(--base-modal-content-inset);
    padding: var(--klc-space-8) var(--klc-space-12);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-notice-background);
    border: 1px solid var(--klc-color-ui-border);
  }

  .definition-description p {
    margin: 0;
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    color: var(--klc-color-ui-muted);
  }

  .slide-enter-active,
  .slide-leave-active {
    transition:
      opacity 0.2s ease,
      max-height 0.2s ease,
      margin 0.2s ease;
    overflow: hidden;
    max-height: 200px;
  }

  .slide-enter-from,
  .slide-leave-to {
    opacity: 0;
    max-height: 0;
    margin-top: 0;
    margin-bottom: 0;
  }
</style>
