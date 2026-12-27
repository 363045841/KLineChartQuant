<!-- 通用 Navigator 详情区：滚动的业务内容与可选底部动作区，提供焦点入口。 -->
<template>
  <section ref="root" class="navigator-detail" tabindex="-1" :aria-label="label">
    <OverlayScrollArea class="navigator-detail__scroll" :focus-label="label">
      <div class="navigator-detail__content">
        <slot />
      </div>
    </OverlayScrollArea>
    <footer v-if="$slots['actions-start'] || $slots['actions-end']" class="navigator-detail__footer">
      <ModalActions>
        <template v-if="$slots['actions-start']" #start>
          <slot name="actions-start" />
        </template>
        <template v-if="$slots['actions-end']" #end>
          <slot name="actions-end" />
        </template>
      </ModalActions>
    </footer>
  </section>
</template>

<script setup lang="ts">
  import ModalActions from '@vue-src/components/common/dialog/ModalActions.vue'
  import OverlayScrollArea from '@vue-src/components/common/scroll/OverlayScrollArea.vue'
  import { useTemplateRef } from 'vue'

  defineProps<{ label: string }>()

  const root = useTemplateRef<HTMLElement>('root')

  /** 把焦点交给内容区容器，compact 页面切换时由弹窗壳调用。 */
  function focus(): void {
    root.value?.focus({ preventScroll: true })
  }

  defineExpose({ focus })
</script>

<style scoped>
  .navigator-detail {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .navigator-detail__scroll {
    flex: 1;
    min-block-size: 0;
  }

  .navigator-detail__content {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-block-size: 100%;
    padding-block: var(--klc-space-16);
    padding-inline: var(--base-modal-content-inset);
    container-type: inline-size;
  }

  .navigator-detail__footer {
    flex-shrink: 0;
    padding-block: var(--klc-space-8) var(--navigator-detail-footer-padding-block-end, var(--klc-space-8));
  }
</style>
