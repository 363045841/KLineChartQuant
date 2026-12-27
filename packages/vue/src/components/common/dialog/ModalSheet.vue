<!-- 通用底部表面：基于 BaseModal sheet 形态，复用弹窗高度链与 ModalScrollArea。 -->
<template>
  <BaseModal
    :open="open"
    :aria-label="label"
    body="list"
    presentation="sheet"
    :draggable="false"
    initial-focus="container"
    @update:open="emit('update:open', $event)"
  >
    <div v-if="open" class="modal-sheet">
      <span class="modal-sheet__grip" aria-hidden="true"></span>
      <ModalScrollArea class="modal-sheet__scroll">
        <div class="modal-sheet__body"><slot /></div>
      </ModalScrollArea>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/navigation/navigator-group.css'
  import '@vue-src/components/settings/impl/settings-page.css'

  import BaseModal from './BaseModal.vue'
  import ModalScrollArea from './ModalScrollArea.vue'

  withDefaults(
    defineProps<{
      open: boolean
      label: string
    }>(),
    {},
  )
  const emit = defineEmits<{ 'update:open': [value: boolean] }>()
</script>

<style scoped>
  .modal-sheet {
    --modal-sheet-chrome-block-size: var(--klc-space-16);
    --navigator-item-block-size: var(--klc-density-touch);
    --navigator-item-font-size: var(--klc-text-14-font-size);
    --navigator-item-line-height: var(--klc-text-14-line-height);
    --settings-group-title-inset: var(--klc-space-12);

    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-block-size: 0;
    padding-block-start: var(--klc-space-8);
  }

  .modal-sheet__grip {
    flex: none;
    align-self: center;
    inline-size: var(--klc-space-40);
    block-size: var(--klc-space-4);
    margin-block-end: var(--klc-space-4);
    border-radius: var(--klc-radius-full);
    background: var(--klc-color-ui-border);
  }

  .modal-sheet__scroll {
    flex: 1 1 auto;
    min-block-size: 0;
    max-block-size: calc(
      var(--base-modal-sheet-max-height) - var(--modal-sheet-chrome-block-size)
    );
  }

  .modal-sheet__body {
    display: flex;
    flex-direction: column;
    padding: var(--klc-space-4) var(--klc-space-12) var(--klc-space-12);
  }

  .modal-sheet__body :deep(.navigator-item__icon) {
    inline-size: calc(var(--klc-space-16) + var(--klc-space-2));
    block-size: calc(var(--klc-space-16) + var(--klc-space-2));
  }

  .modal-sheet__body :deep(.settings-group-title) {
    padding-block-start: var(--klc-space-8);
  }

  .modal-sheet__body :deep(.navigator-group:first-child .settings-group-title) {
    padding-block-start: var(--klc-space-4);
  }

  .modal-sheet__body :deep(.navigator-item__value) {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .modal-sheet__body :deep(.navigator-item__check) {
    flex: none;
    inline-size: var(--klc-space-16);
    block-size: var(--klc-space-16);
  }
</style>
