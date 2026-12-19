<!--
  行情数据源管理：按连接分组展示 Provider，地址是连接级配置，使用策略是 Provider 级配置。
  与商品选择 / 指标选择共用同一套模态外壳、搜索栏与列表条目视觉。
-->
<template>
  <BaseModal
    :open="show"
    title="行情数据源"
    size="md"
    @update:open="!$event && emit('close')"
  >
    <template #tabs>
      <ModalSearchBar
        v-model="searchQuery"
        placeholder="搜索数据源..."
        aria-label="搜索数据源"
      >
        <BaseTooltip content="重新检测" placement="bottom" trigger-display="contents">
          <BaseIconButton
            :label="'刷新数据源状态'"
            :disabled="refreshing"
            @click="refreshAll"
          >
            <IconTablerRefresh :class="{ 'klc-spin': refreshing }" aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </ModalSearchBar>
    </template>

    <div class="source-body">
      <div class="source-list">
        <BaseEmptyState v-if="groups.length === 0" role="status">暂无可用数据源，请连接一个行情源。</BaseEmptyState>
        <BaseEmptyState v-else-if="filteredGroups.length === 0" role="status">
          <template #icon><IconTablerSearch /></template>
          未找到匹配的数据源
        </BaseEmptyState>

          <section
            v-for="group in filteredGroups"
            :key="group.connection.id"
            class="source-group"
          >
            <header class="source-group__header">
              <span class="source-group__title">{{ group.title }}</span>
              <BaseChip v-if="group.shared" variant="outline">共用连接</BaseChip>
            </header>

            <!-- 地址是连接级配置：一个连接只出现一个编辑入口 -->
            <div v-if="group.editable" class="source-endpoint">
              <IconTablerLink class="source-endpoint__icon" aria-hidden="true" />
              <input
                class="source-endpoint__input"
                type="url"
                :value="drafts[group.connection.id]"
                :placeholder="group.connection.defaultBaseUrl"
                autocomplete="off"
                spellcheck="false"
                :aria-label="`${group.title} 连接地址`"
                @input="onDraftInput(group.connection.id, $event)"
              />
              <BaseButton
                v-if="dirtyConnections.has(group.connection.id)"
                size="sm"
                variant="primary"
                @click="apply(group.connection.id)"
              >
                应用
              </BaseButton>
            </div>
            <div
              v-else-if="group.connection.defaultBaseUrl"
              class="source-endpoint source-endpoint--readonly"
            >
              <IconTablerLink class="source-endpoint__icon" aria-hidden="true" />
              <code class="source-endpoint__value">
                {{ group.connection.baseUrl ?? group.connection.defaultBaseUrl }}
              </code>
              <BaseChip variant="outline">宿主托管</BaseChip>
            </div>
            <p v-if="errors[group.connection.id]" class="source-endpoint__error" role="alert">
              {{ errors[group.connection.id] }}
            </p>

            <ConnectorNetworkEditor
              v-if="group.networkConfigurable"
              :show="show"
              :connection-id="group.connection.id"
              :connection-title="group.title"
            />

            <ul
              class="source-providers"
              @pointerover="onProviderPointerOver($event, group.connection.id)"
              @pointerleave="hideProviderHighlight(group.connection.id)"
              @focusin="onProviderPointerOver($event, group.connection.id)"
              @focusout="hideProviderHighlight(group.connection.id)"
            >
              <SlidingHighlight
                :ref="providerHighlightRef(group.connection.id)"
                class="source-providers__highlight"
              />
              <li
                v-for="provider in group.providers"
                :key="provider.id"
                class="provider-row"
                :title="provider.description || undefined"
              >
                <div class="provider-row__identity">
                  <span class="provider-row__name">{{ provider.name }}</span>
                  <span class="provider-row__meta">
                    <span class="provider-status" :class="`is-${provider.status.tone}`">
                      <span class="provider-status__dot" aria-hidden="true" />
                      {{ provider.status.label }}
                    </span>
                    <span v-for="badge in provider.badges" :key="badge" class="type-badge">
                      {{ badge }}
                    </span>
                  </span>
                </div>

                <div class="provider-row__controls">
                  <ToggleSwitch
                    size="compact"
                    :model-value="provider.enabled"
                    :label="`${provider.name} 启用`"
                    @update:model-value="setEnabled(provider.id, $event)"
                  />
                </div>
              </li>
            </ul>
          </section>
        </div>

      <div v-if="$slots['source-management']" class="source-host">
        <slot name="source-management" />
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/control-cluster.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import ModalSearchBar from '@vue-src/components/common/dialog/ModalSearchBar.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import ConnectorNetworkEditor from '@vue-src/components/market/ConnectorNetworkEditor.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import { useMarketDataManagement } from '@vue-src/composables/market/useMarketDataManagement.js'
  import type { SlidingHighlightHandle } from '@vue-src/composables/ui/useSlidingHighlight.js'
  import {
    IconLink as IconTablerLink,
    IconRefresh as IconTablerRefresh,
    IconSearch as IconTablerSearch,
  } from '@vue-src/icons/index.js'
  import { ref, watch } from 'vue'

  const props = defineProps<{ show: boolean }>()
  const emit = defineEmits<{ close: [] }>()

  const {
    groups,
    filteredGroups,
    dirtyConnections,
    searchQuery,
    drafts,
    errors,
    resetDrafts,
    setDraft,
    apply,
    setEnabled,
    refresh,
  } = useMarketDataManagement()

  const refreshing = ref(false)

  /*
   * 每个连接一张卡片，卡片自带圆角与 overflow 裁剪，单块高亮跨卡片会盖住圆角；
   * 因此按卡片各持一块高亮，指针落在哪组就移动哪一块。
   */
  const providerHighlights = new Map<string, SlidingHighlightHandle>()
  /** 每个分组一条稳定的 ref 回调：内联箭头每次渲染都会换身份，会让 Vue 反复清空再登记。 */
  const providerHighlightSetters = new Map<string, (instance: unknown) => void>()

  /** 取分组对应的稳定 ref 回调。 */
  function providerHighlightRef(id: string): (instance: unknown) => void {
    let setter = providerHighlightSetters.get(id)
    if (!setter) {
      setter = (instance) => setProviderHighlight(id, instance)
      providerHighlightSetters.set(id, setter)
    }
    return setter
  }

  /** 类型守卫：模板的 ref 回调只会给出组件实例，这里按结构确认它确实是高亮块句柄。 */
  function isHighlightHandle(value: unknown): value is SlidingHighlightHandle {
    return (
      typeof value === 'object' &&
      value !== null &&
      'moveTo' in value &&
      typeof value.moveTo === 'function' &&
      'hide' in value &&
      typeof value.hide === 'function'
    )
  }

  /** 组件挂载时登记、卸载时移除对应卡片的高亮块。 */
  function setProviderHighlight(id: string, instance: unknown): void {
    if (isHighlightHandle(instance)) providerHighlights.set(id, instance)
    else providerHighlights.delete(id)
  }

  /** 指针/焦点进入某组 provider 行：收起其余组的块，再移动本组的块。 */
  function onProviderPointerOver(event: Event, id: string): void {
    const target = event.target instanceof Element ? event.target : null
    const row = target?.closest<HTMLElement>('.provider-row') ?? null
    if (!row) return
    for (const [key, highlight] of providerHighlights) {
      if (key !== id) highlight.hide()
    }
    providerHighlights.get(id)?.moveTo(row)
  }

  function hideProviderHighlight(id: string): void {
    providerHighlights.get(id)?.hide()
  }

  /** 每次打开重建草稿，并强制刷新全部状态。 */
  async function refreshAll(): Promise<void> {
    refreshing.value = true
    try {
      await refresh()
    } finally {
      refreshing.value = false
    }
  }

  function onDraftInput(id: string, event: Event): void {
    setDraft(id, (event.target as HTMLInputElement).value)
  }

  watch(
    () => props.show,
    (show) => {
      if (!show) return
      resetDrafts()
      void refreshAll()
    },
    { immediate: true },
  )
</script>

<style scoped>
  .source-body {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  /* ── 列表：每个连接一张卡片 ── */
  .source-list {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-12, 12px);
    padding: var(--klc-space-12, 12px) var(--base-modal-content-inset);
  }


  .source-group {
    /* 分组内所有平铺区块共用同一水平内衬与行间距，网络代理编辑器也从这里继承。 */
    --source-group-inset: 14px;
    --source-group-row-gap: 10px;
    overflow: hidden;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: color-mix(in srgb, var(--klc-color-ui-control-background) 45%, transparent);
  }

  .source-group__header {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-12, 12px) var(--source-group-inset) var(--klc-space-8, 8px);
  }

  .source-group__title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-label-12-font-size, 12px);
    letter-spacing: var(--klc-text-label-12-letter-spacing, 0);
  }

  /* ── 连接地址 ── */
  .source-endpoint {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    height: var(--klc-density-default, 32px);
    margin: 0 var(--source-group-inset) var(--source-group-row-gap);
    padding: 0 var(--klc-space-8, 8px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-surface);
    transition: border-color var(--klc-motion-dur-fast)
      var(--klc-motion-ease-out);
  }

  /* 聚焦只提亮已有边框，不画焦点环、不加外发光。 */
  .source-endpoint:focus-within {
    border-color: var(--klc-color-ui-border-strong);
  }

  .source-endpoint--readonly {
    padding-right: 8px;
    background: transparent;
    border-style: dashed;
  }

  .source-endpoint__icon {
    flex: 0 0 auto;
    width: 14px;
    height: 14px;
    color: var(--klc-color-ui-muted);
  }

  .source-endpoint__input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--klc-color-ui-text);
    font-family: var(--klc-font-family-mono);
    font-size: 12px;
    font-weight: var(--klc-font-weight-mono);
    outline: none;
  }

  .source-endpoint__value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: 12px;
    font-weight: var(--klc-font-weight-mono);
  }

  .source-endpoint__error {
    margin: calc(-1 * var(--klc-space-4, 4px)) var(--source-group-inset)
      var(--source-group-row-gap);
    padding: 0;
    color: var(--klc-color-ui-danger);
    font-size: var(--klc-text-11-mono-font-size, 11px);
  }

  /* ── Provider 条目 ── */
  .source-providers {
    /* 滑动高亮的定位上下文；块随卡片一起被 overflow 裁剪。 */
    position: relative;
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
    border-top: 1px solid var(--klc-color-ui-border);
  }

  /* 行铺满卡片整宽，高亮块保持直角贴边。 */
  .source-providers__highlight {
    --sliding-highlight-radius: 0;
  }

  .provider-row {
    /* 文字压在滑动高亮块之上；悬停底色由块统一提供。 */
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-12, 12px);
    padding: var(--source-group-row-gap) var(--source-group-inset);
  }

  .provider-row + .provider-row {
    border-top: 1px solid color-mix(in srgb, var(--klc-color-ui-border) 60%, transparent);
  }

  .provider-row__identity {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .provider-row__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--klc-color-foreground);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .provider-row__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .type-badge {
    padding: 0 7px;
    border-radius: 4px;
    background: var(--klc-color-ui-control-background);
    color: var(--klc-color-ui-muted);
    font-size: 10px;
    line-height: 1.7;
    white-space: nowrap;
  }

  /* 状态：带底色的小胶囊，一眼区分在线 / 离线 */
  .provider-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 8px 0 6px;
    border-radius: 999px;
    background: color-mix(in srgb, currentColor 13%, transparent);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 12px);
    line-height: 1.7;
    white-space: nowrap;
  }

  .provider-status__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .provider-status.is-online {
    color: var(--klc-color-ui-success);
  }

  .provider-status.is-online .provider-status__dot {
    box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 22%, transparent);
  }

  .provider-status.is-warning {
    color: var(--klc-color-ui-warning);
  }

  .provider-status.is-offline {
    color: var(--klc-color-ui-danger);
  }

  /* ── 宿主入口 ── */
  .source-host {
    flex: 0 0 auto;
    padding: var(--klc-space-12, 12px) var(--base-modal-content-inset);
    border-top: 1px solid var(--klc-color-ui-border);
  }

  @media (max-width: 520px) {
    .provider-row {
      align-items: flex-start;
      flex-direction: column;
      gap: 10px;
    }

    .provider-row__controls {
      width: 100%;
      flex-wrap: wrap;
    }
  }
</style>
