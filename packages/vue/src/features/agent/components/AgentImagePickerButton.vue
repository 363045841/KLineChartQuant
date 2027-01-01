<!-- 图片选择入口：共享胶囊按钮与隐藏 file input，只上报选择到的文件，校验由内容草稿统一负责。 -->
<template>
  <span class="agent-image-picker">
    <BaseTooltip :content="text.addImage" placement="top">
      <BaseChipButton
        icon-only
        :disabled="disabled"
        :aria-label="text.addImage"
        @click="chooseImage"
      >
        <IconPlus aria-hidden="true" />
      </BaseChipButton>
    </BaseTooltip>
    <input
      ref="fileInput"
      type="file"
      hidden
      :accept="AGENT_IMAGE_ACCEPT"
      multiple
      @change="onFilesSelected"
    />
  </span>
</template>

<script setup lang="ts">
  import BaseChipButton from '@vue-src/components/common/button/BaseChipButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconPlus } from '@vue-src/icons/index.js'
  import { computed, ref } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import { AGENT_IMAGE_ACCEPT } from '../user-content/types.js'

  const props = withDefaults(
    defineProps<{
      locale: AgentLocale
      disabled?: boolean
    }>(),
    { disabled: false },
  )
  const emit = defineEmits<{ 'add-files': [files: File[]] }>()

  const text = computed(() => getAgentCopy(props.locale))
  const fileInput = ref<HTMLInputElement | null>(null)

  /** 打开系统文件选择。 */
  function chooseImage(): void {
    fileInput.value?.click()
  }

  /** 读取选择文件并清空 input，允许连续选择同一文件。 */
  function onFilesSelected(event: Event): void {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || input.files === null) return
    const files = Array.from(input.files)
    input.value = ''
    if (files.length > 0) emit('add-files', files)
  }
</script>

<style scoped>
  .agent-image-picker {
    display: inline-flex;
  }
</style>
