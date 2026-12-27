<!-- 设置详情区：独立滚动内容与底部操作栏，不重复设置壳的顶部导航。 -->
<template>
  <section ref="root" class="settings-detail" tabindex="-1" :aria-label="page.label">
    <OverlayScrollArea
      class="settings-detail__scroll"
      :focus-label="page.label"
    >
      <div class="settings-detail__content">
        <slot :page="page.id" />
      </div>
    </OverlayScrollArea>
    <footer v-if="$slots.actions" class="settings-detail__footer">
      <ModalActions>
        <template #start>
          <slot name="actions" :page="page.id" />
        </template>
      </ModalActions>
    </footer>
  </section>
</template>

<script setup lang="ts">
  import ModalActions from '@vue-src/components/common/dialog/ModalActions.vue'
  import OverlayScrollArea from '@vue-src/components/common/scroll/OverlayScrollArea.vue'
  import { useTemplateRef } from 'vue'
  import type { SettingsPageDescriptor, SettingsPageId } from '../types.js'

  defineProps<{ page: SettingsPageDescriptor<SettingsPageId> }>()

  const root = useTemplateRef<HTMLElement>('root')

  /** 将焦点移到中性的详情容器，供 compact 页面切换时接管焦点且不触发表单控件。 */
  function focus(): void {
    root.value?.focus({ preventScroll: true })
  }

  defineExpose({ focus })
</script>

<style scoped>
  .settings-detail {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .settings-detail__scroll {
    flex: 1;
    min-block-size: 0;
  }

  /* 内容盒唯一所有者：左右安全区、纵向节奏、容器查询与整行铺满规则集中在这里。 */
  .settings-detail__content {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-block-size: 100%;
    padding-block: var(--klc-space-16);
    padding-inline: var(--base-modal-content-inset);
    container-type: inline-size;
  }

  .settings-detail__content :deep([data-settings-item]:not([data-settings-item-bleed='false'])) {
    box-sizing: border-box;
    margin-inline: calc(-1 * var(--base-modal-content-inset));
    padding-inline: var(--base-modal-content-inset);
  }

  .settings-detail__footer {
    flex-shrink: 0;
    padding-block: var(--klc-space-8) var(--settings-detail-footer-padding-block-end);
  }
</style>
