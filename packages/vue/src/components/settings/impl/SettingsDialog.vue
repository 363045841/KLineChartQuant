<!-- 通用设置窗口：左侧固定导航与搜索，右侧呈现可独立滚动的详情页并定位目标设置项。 -->
<template>
  <BaseModal
    class="settings-dialog settings-scope"
    :open="active !== undefined"
    :title="title"
    width="min(94vw, 960px)"
    body="list"
    @update:open="!$event && emit('update:target', null)"
  >
    <div v-if="active" class="settings-dialog__layout">
      <nav ref="navigation" class="settings-dialog__nav" :aria-label="title">
        <div class="settings-dialog__search" @keydown="onSearchKeydown">
          <SearchField
            v-model="query"
            variant="compact"
            :placeholder="searchPlaceholder"
            :aria-label="searchPlaceholder"
          />
        </div>

        <template v-if="!hasQuery">
          <div
            v-for="group in groups"
            :key="group.id"
            class="settings-dialog__group"
            :data-group="group.id"
          >
            <h3 class="settings-group-title">{{ group.label }}</h3>
            <button
              v-for="entry in group.pages"
              :key="entry.id"
              type="button"
              class="settings-dialog__link"
              :aria-current="entry.id === active.id ? 'page' : undefined"
              :aria-controls="panelId"
              @click="selectPage(entry.id)"
            >
              <component
                :is="entry.icon"
                class="settings-dialog__link-icon klc-icon--mono"
                aria-hidden="true"
              />
              <span>{{ entry.label }}</span>
            </button>
          </div>
        </template>

        <div v-else class="settings-dialog__results" role="listbox" :aria-label="searchPlaceholder">
          <template v-if="results.length > 0">
            <button
              v-for="(result, index) in results"
              :key="resultKey(result)"
              type="button"
              class="settings-dialog__result"
              role="option"
              :aria-selected="index === activeResultIndex"
              @click="selectResult(result)"
              @pointerenter="activeResultIndex = index"
            >
              <span class="settings-dialog__result-path">{{ resultPath(result) }}</span>
              <span class="settings-dialog__result-label">
                {{ result.item ? result.item.label : result.page.label }}
              </span>
            </button>
          </template>
          <p v-else class="settings-empty settings-dialog__search-empty" role="status">
            {{ searchEmptyLabel }}
          </p>
        </div>
      </nav>

      <section :id="panelId" class="settings-dialog__panel" :aria-label="active.label">
        <div
          :key="active.id"
          class="settings-dialog__scroll"
          tabindex="0"
          role="group"
          :aria-label="active.label"
        >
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
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import { computed, ref, useId, useTemplateRef, watch, watchPostEffect } from 'vue'
  import type { SettingsGroup, SettingsTarget } from '../types.js'
  import './settings-jump.css'
  import './settings-page.css'
  import { type SettingsSearchResult, searchSettings } from './settingsSearch.js'
  import { useSettingsJump } from './useSettingsJump.js'

  const props = defineProps<{
    target: SettingsTarget<Page> | null
    groups: readonly SettingsGroup<Page>[]
    title: string
    searchPlaceholder: string
    searchEmptyLabel: string
  }>()
  const emit = defineEmits<{ 'update:target': [target: SettingsTarget<Page> | null] }>()

  const panelId = `settings-panel-${useId()}`
  const navigation = useTemplateRef<HTMLElement>('navigation')
  const query = ref('')
  const activeResultIndex = ref(0)
  const active = computed(() =>
    props.groups.flatMap((group) => group.pages).find((entry) => entry.id === props.target?.page),
  )
  const hasQuery = computed(() => query.value.trim().length > 0)
  const results = computed(() => searchSettings(props.groups, query.value))

  useSettingsJump({
    target: () => props.target,
  })

  /** 导航页签只改变页面，不携带具体设置项。 */
  function selectPage(page: Page): void {
    emit('update:target', { page })
  }

  /** 返回搜索结果的唯一渲染键。 */
  function resultKey(result: SettingsSearchResult<Page>): string {
    return result.item ? `${result.page.id}:${result.item.id}` : result.page.id
  }

  /** 搜索结果展示所属分组与页面路径，设置项结果再展示项标签。 */
  function resultPath(result: SettingsSearchResult<Page>): string {
    return result.item ? `${result.group.label} / ${result.page.label}` : result.group.label
  }

  /** 选中搜索结果并立即清空查询，恢复导航视图。 */
  function selectResult(result: SettingsSearchResult<Page>): void {
    emit(
      'update:target',
      result.item ? { page: result.page.id, item: result.item.id } : { page: result.page.id },
    )
    query.value = ''
    activeResultIndex.value = 0
  }

  /** 搜索框内上下移动结果、回车跳转。 */
  function onSearchKeydown(event: KeyboardEvent): void {
    if (!hasQuery.value) return
    const count = results.value.length
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (count > 0) activeResultIndex.value = (activeResultIndex.value + 1) % count
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (count > 0) activeResultIndex.value = (activeResultIndex.value - 1 + count) % count
    } else if (event.key === 'Enter') {
      const result = results.value[activeResultIndex.value]
      if (!result) return
      event.preventDefault()
      selectResult(result)
    }
  }

  watch(results, () => {
    activeResultIndex.value = 0
  })
  watch(
    () => props.target,
    (next) => {
      if (next) return
      query.value = ''
      activeResultIndex.value = 0
    },
  )

  // 直接打开子页时，将侧栏选中项滚入视野。
  watchPostEffect(() => {
    if (active.value)
      navigation.value
        ?.querySelector('[aria-current="page"]')
        ?.scrollIntoView?.({ block: 'nearest' })
  })
</script>

<style scoped>
  .settings-dialog__layout {
    /* 设置域统一覆盖搜索框边框：普通与聚焦态均不展示边框。 */
    --search-field-border-color: transparent;
    --search-field-focus-border-color: transparent;

    display: grid;
    grid-template-columns: var(--settings-dialog-nav-inline-size) minmax(0, 1fr);
    flex: 1;
    min-block-size: 0;
    border-top: 1px solid var(--klc-color-ui-border);
  }

  .settings-dialog__nav {
    --settings-nav-inline-inset: var(--klc-space-12);
    --settings-group-title-inset: var(--settings-nav-inline-inset);

    min-block-size: 0;
    padding: var(--klc-space-12) var(--klc-space-8);
    overflow: auto;
    overscroll-behavior: contain;
    border-inline-end: 1px solid var(--klc-color-ui-border);
    background: color-mix(in srgb, var(--klc-color-ui-input) 45%, var(--klc-color-ui-surface));
  }

  .settings-dialog__search {
    margin-block-end: var(--klc-space-12);
  }

  .settings-dialog__results {
    display: grid;
    gap: var(--klc-space-2);
  }

  .settings-dialog__search-empty {
    text-align: center;
  }

  .settings-dialog__result {
    box-sizing: border-box;
    display: grid;
    gap: var(--klc-space-2);
    inline-size: 100%;
    padding: var(--klc-space-4) var(--settings-nav-inline-inset);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .settings-dialog__result[aria-selected='true'] {
    background: var(--klc-color-ui-selected);
  }

  .settings-dialog__result:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .settings-dialog__result-path {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-12-line-height);
    overflow-wrap: anywhere;
  }

  .settings-dialog__result-label {
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    overflow-wrap: anywhere;
  }

  .settings-dialog__group {
    --settings-group-accent: var(--klc-color-ui-text);

    display: grid;
    gap: var(--klc-space-2);
  }

  .settings-dialog__group[data-group='market'] {
    --settings-group-accent: var(--klc-color-time-share-price-line);
  }

  .settings-dialog__group[data-group='agent'] {
    --settings-group-accent: var(--klc-color-avwap-line);
  }

  .settings-dialog__group[data-group='web-search'] {
    --settings-group-accent: var(--klc-color-mtf-overlay);
  }

  .settings-dialog__group[data-group='appearance'] {
    --settings-group-accent: var(--klc-color-time-share-avg-line);
  }

  .settings-dialog__group[data-group='chart'] {
    --settings-group-accent: var(--klc-color-palette-i3);
  }

  .settings-dialog__group[data-group='experiment'] {
    --settings-group-accent: var(--klc-color-palette-i5);
  }

  .settings-dialog__group[data-group='about'] {
    --settings-group-accent: var(--klc-color-ui-muted);
  }

  .settings-dialog__group + .settings-dialog__group {
    margin-block-start: var(--klc-space-12);
  }

  .settings-dialog__link {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    inline-size: 100%;
    min-block-size: var(--klc-density-default);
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

  .settings-dialog__link-icon {
    color: var(--klc-color-ui-muted);
  }

  .settings-dialog__link:hover .settings-dialog__link-icon,
  .settings-dialog__link:focus-visible .settings-dialog__link-icon {
    color: var(--klc-color-ui-text);
  }

  .settings-dialog__link[aria-current='page'] .settings-dialog__link-icon {
    color: var(--settings-group-accent);
  }

  .settings-dialog__link:hover {
    background: var(--klc-color-ui-hover);
  }

  .settings-dialog__link[aria-current='page'] {
    background: var(--klc-color-ui-selected);
    font-weight: var(--klc-font-weight-ui);
  }

  .settings-dialog__link:focus-visible,
  .settings-dialog__scroll:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .settings-dialog__panel {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .settings-dialog__content,
  .settings-dialog__actions {
    padding-inline: var(--base-modal-content-inset);
  }

  .settings-dialog__scroll {
    flex: 1;
    min-block-size: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
  }

  /* 内容区独占页面横向安全区与容器查询；页面内组件只负责纵向流与分组。 */
  .settings-dialog__content {
    box-sizing: border-box;
    padding-block: var(--klc-space-16);
    container-type: inline-size;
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
      grid-template-columns:
        clamp(
          var(--settings-dialog-compact-nav-min-inline-size),
          25vw,
          var(--settings-dialog-compact-nav-max-inline-size)
        )
        minmax(0, 1fr);
    }

    .settings-dialog__nav {
      --settings-nav-inline-inset: var(--klc-space-8);

      padding-inline: var(--klc-space-4);
    }
  }
</style>
