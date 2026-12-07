<!--
  警报消息编辑器：多行模板 + 占位符菜单 + 渲染预览。
  - 占位符只在光标处插入，不覆盖用户已经写好的内容；
  - 预览由调用方用同一份 core 渲染器算好，这里只展示。
-->
<template>
  <div class="alert-message">
    <div class="alert-message__head">
      <span class="alert-message__label">消息</span>
      <DropMenu
        label="插入占位符"
        :groups="groups"
        :tooltip="false"
        density="loose"
        @select="insert"
      >
        <template #trigger>
          <span>插入占位符</span>
          <IconChevronDown class="alert-message__chevron" aria-hidden="true" />
        </template>
        <template #item="{ item, select }">
          <button type="button" class="alert-message__token" @click="select">
            <span class="alert-message__token-id">{{ item.label }}</span>
            <span class="alert-message__token-description">{{ descriptionOf(item.id) }}</span>
          </button>
        </template>
      </DropMenu>
    </div>

    <BaseTextarea ref="field" v-model="model" live :min-rows="3" :max-rows="6" />

    <div v-if="preview !== undefined" class="alert-message__preview">
      <div class="alert-message__preview-head">
        <span>预览</span>
        <span class="alert-message__preview-mode">文本</span>
      </div>
      <p class="alert-message__preview-text">{{ preview || '暂无行情预览' }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { AlertPlaceholder } from '@vue-src/composables/alerts/placeholders.js'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed, useTemplateRef } from 'vue'

  const props = defineProps<{
    readonly placeholders: readonly AlertPlaceholder[]
    /** 已渲染的预览文本；省略时不展示预览区。 */
    readonly preview?: string
  }>()
  const model = defineModel<string>({ required: true })

  const field = useTemplateRef<InstanceType<typeof BaseTextarea>>('field')

  const groups = computed<readonly DropMenuGroup[]>(() => [
    {
      id: 'tokens',
      label: '',
      items: props.placeholders.map(({ id, label }) => ({ id, label })),
    },
  ])

  /** 菜单行说明与插入内容共用同一份占位符清单，避免两处文案漂移。 */
  function descriptionOf(id: string): string {
    return props.placeholders.find((item) => item.id === id)?.description ?? ''
  }

  /** 把占位符插到光标处；菜单选完即关闭。 */
  function insert(_group: string, id: string): void {
    field.value?.insertAtCursor(`{{${id}}}`)
  }
</script>

<style scoped>
  .alert-message {
    display: grid;
    gap: var(--klc-space-8);
  }

  .alert-message__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
  }

  .alert-message__label {
    font-size: var(--klc-text-label-12-font-size);
    font-weight: var(--klc-text-label-12-font-weight);
    line-height: var(--klc-text-label-12-line-height);
  }

  .alert-message__chevron {
    width: 14px;
    height: 14px;
    margin-left: var(--klc-space-4);
  }

  /* 菜单行：占位符一行，说明一行，整行可点。 */
  .alert-message__token {
    display: grid;
    gap: 2px;
    width: 100%;
    padding: var(--klc-space-6, 6px) var(--klc-space-8);
    border: 0;
    border-radius: var(--klc-radius-sm, 6px);
    background: transparent;
    color: var(--klc-color-ui-text);
    text-align: left;
    cursor: pointer;
  }

  .alert-message__token:hover,
  .alert-message__token:focus-visible {
    background: var(--klc-color-ui-hover);
  }

  .alert-message__token-id {
    font-family: var(--klc-font-mono, ui-monospace, monospace);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .alert-message__token-description {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .alert-message__preview {
    display: grid;
    gap: var(--klc-space-8);
    padding: var(--klc-space-8) var(--klc-space-12);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-sm, 6px);
  }

  .alert-message__preview-head {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .alert-message__preview-mode {
    color: var(--klc-color-ui-text);
  }

  .alert-message__preview-text {
    margin: 0;
    font-size: var(--klc-text-copy-12-font-size);
    line-height: var(--klc-text-copy-12-line-height);
    overflow-wrap: anywhere;
  }
</style>
