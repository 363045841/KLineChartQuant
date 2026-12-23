<!-- 通用设置窗口：分组导航固定在左侧，每次呈现一个可独立滚动的详情页。 -->
<template>
  <BaseModal
    class="settings-dialog"
    :open="active !== undefined"
    :title="title"
    width="min(94vw, 960px)"
    body="list"
    @update:open="!$event && emit('update:page', null)"
  >
    <div v-if="active" class="settings-dialog__layout">
      <nav ref="navigation" class="settings-dialog__nav" :aria-label="title">
        <div v-for="group in groups" :key="group.id" class="settings-dialog__group">
          <h3 class="settings-dialog__group-title">{{ group.label }}</h3>
          <button
            v-for="entry in group.pages"
            :key="entry.id"
            type="button"
            class="settings-dialog__link"
            :aria-current="entry.id === active.id ? 'page' : undefined"
            :aria-controls="panelId"
            @click="emit('update:page', entry.id)"
          >
            {{ entry.label }}
          </button>
        </div>
      </nav>

      <section :id="panelId" class="settings-dialog__panel" :aria-label="active.label">
        <div :key="active.id" class="settings-dialog__scroll" tabindex="0" role="group" :aria-label="active.label">
          <div class="settings-dialog__content">
            <slot :page="active.id" />
          </div>
        </div>
        <footer v-if="$slots.actions" class="settings-dialog__actions">
          <slot name="actions" :page="active.id" />
        </footer>
      </section>
    </div>
  </BaseModal>
</template>

<script setup lang="ts" generic="Page extends string">
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import { computed, useId, useTemplateRef, watchPostEffect } from 'vue'
  import type { SettingsGroup } from '../types.js'

  const props = defineProps<{
    page: Page | null
    groups: readonly SettingsGroup<Page>[]
    title: string
  }>()
  const emit = defineEmits<{ 'update:page': [page: Page | null] }>()

  const panelId = `settings-panel-${useId()}`
  const navigation = useTemplateRef<HTMLElement>('navigation')
  const active = computed(() =>
    props.groups.flatMap((group) => group.pages).find((entry) => entry.id === props.page),
  )

  // 直接打开子页时，将侧栏选中项滚入视野。
  watchPostEffect(() => {
    if (active.value) navigation.value?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
  })
</script>

<style scoped>
  .settings-dialog {
    height: 720px;
  }

  .settings-dialog__layout {
    /* 设置域统一覆盖搜索框边框：普通与聚焦态均不展示边框。 */
    --search-field-border-color: transparent;
    --search-field-focus-border-color: transparent;

    display: grid;
    grid-template-columns: 204px minmax(0, 1fr);
    flex: 1;
    min-height: 0;
    border-top: 1px solid var(--klc-color-ui-border);
  }

  .settings-dialog__nav {
    --settings-nav-inline-inset: var(--klc-space-12);

    min-height: 0;
    padding: var(--klc-space-12) var(--klc-space-8);
    overflow: auto;
    overscroll-behavior: contain;
    border-inline-end: 1px solid var(--klc-color-ui-border);
    background: color-mix(in srgb, var(--klc-color-ui-input) 45%, var(--klc-color-ui-surface));
  }

  .settings-dialog__group {
    display: grid;
    gap: var(--klc-space-2);
  }

  .settings-dialog__group + .settings-dialog__group {
    margin-block-start: var(--klc-space-12);
  }

  .settings-dialog__group-title {
    margin: 0;
    padding: var(--klc-space-4) var(--settings-nav-inline-inset) var(--klc-space-2);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    font-weight: var(--klc-text-label-12-font-weight);
    line-height: var(--klc-text-12-line-height);
  }

  .settings-dialog__link {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: var(--klc-density-default, 32px);
    padding: var(--klc-space-4) var(--settings-nav-inline-inset);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    text-align: start;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .settings-dialog__link:hover {
    background: var(--klc-color-ui-hover);
  }

  .settings-dialog__link[aria-current='page'] {
    background: var(--klc-color-ui-selected);
    font-weight: var(--klc-text-label-12-font-weight);
  }

  .settings-dialog__link:focus-visible,
  .settings-dialog__scroll:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .settings-dialog__panel {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .settings-dialog__content,
  .settings-dialog__actions {
    padding-inline: var(--base-modal-content-inset);
  }

  .settings-dialog__scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
  }

  .settings-dialog__content {
    --settings-row-inset: var(--klc-space-12);

    box-sizing: border-box;
    max-width: 760px;
    margin-inline: auto;
    padding-block: var(--klc-space-16);
  }

  .settings-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--klc-space-8);
    padding-block: var(--klc-space-8);
    border-top: 1px solid var(--klc-color-ui-border);
  }

  @media (max-width: 640px) {
    .settings-dialog__panel {
      --base-modal-content-inset: var(--klc-space-12);
    }

    .settings-dialog__layout {
      grid-template-columns: clamp(84px, 25vw, 150px) minmax(0, 1fr);
    }

    .settings-dialog__nav {
      --settings-nav-inline-inset: var(--klc-space-8);

      padding-inline: var(--klc-space-4);
    }

    .settings-dialog__content {
      --settings-row-inset: var(--klc-space-8);
    }
  }
</style>
