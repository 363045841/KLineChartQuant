<!-- 提供商连接表单字段：名称、协议、Base URL、API Key 与请求头行编辑。 -->
<template>
  <div class="provider-fields">
    <BaseField :label="text.providerName" v-slot="{ controlAttrs }">
      <BaseInput
        v-bind="controlAttrs"
        v-model="draft.name"
        live
        autocomplete="off"
        :placeholder="text.providerName"
      />
    </BaseField>

    <BaseField :label="text.apiProtocol" v-slot="{ controlAttrs }">
      <DropMenu
        fill
        trigger-variant="field"
        :trigger-id="controlAttrs.id"
        :label="text.apiProtocol"
        :groups="protocolGroups"
        :tooltip="false"
        @select="onProtocolSelect"
      >
        <template #trigger>
          <span class="selection-menu__value">{{ protocolLabel }}</span>
          <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
        </template>
      </DropMenu>
    </BaseField>

    <BaseField :label="text.baseUrl" v-slot="{ controlAttrs }">
      <BaseInput
        v-bind="controlAttrs"
        v-model="draft.baseUrl"
        live
        type="url"
        autocomplete="off"
        spellcheck="false"
        placeholder="https://"
      />
    </BaseField>

    <BaseField :label="text.apiKey" v-slot="{ controlAttrs }">
      <BaseInput
        v-bind="controlAttrs"
        v-model="draft.apiKey"
        live
        type="password"
        autocomplete="new-password"
        :placeholder="savedCredential ? '••••••••' : text.apiKeyPlaceholder"
      />
    </BaseField>

    <div class="provider-fields__headers">
      <div class="provider-fields__headers-head">
        <span class="provider-fields__label">{{ text.additionalHeaders }}</span>
        <BaseButton size="inline" @click="emit('addHeader')">{{ text.addHeader }}</BaseButton>
      </div>
      <div
        v-for="(row, index) in draft.headers"
        :key="index"
        class="provider-fields__header-row"
      >
        <BaseInput
          v-model="row.key"
          live
          autocomplete="off"
          spellcheck="false"
          :aria-label="text.headerName"
          :placeholder="text.headerName"
        />
        <BaseInput
          v-model="row.value"
          live
          autocomplete="off"
          spellcheck="false"
          :aria-label="text.headerValue"
          :placeholder="text.headerValue"
        />
        <BaseIconButton
          size="sm"
          tone="danger"
          :label="text.removeHeader"
          @click="emit('removeHeader', index)"
        >
          <IconX aria-hidden="true" />
        </BaseIconButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import {
    PROVIDER_API_PROTOCOLS,
    type ProviderApiProtocol,
  } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import { IconChevronDown, IconX } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type ProviderConnectionFormDraft, providerProtocolLabel } from './types.js'

  const props = defineProps<{
    draft: ProviderConnectionFormDraft
    protocolOptions: readonly { value: ProviderApiProtocol; label: string }[]
    savedCredential: boolean
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ addHeader: []; removeHeader: [index: number] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const protocolLabel = computed(() =>
    providerProtocolLabel(props.draft.protocol, text.value),
  )
  const protocolGroups = computed<readonly DropMenuGroup[]>(() => [
    {
      id: 'protocol',
      label: '',
      items: props.protocolOptions.map((option) => ({
        id: option.value,
        label: option.label,
        selection: 'radio',
        checked: option.value === props.draft.protocol,
      })),
    },
  ])

  /** 协议下拉只接受运行时协议表声明的取值。 */
  function onProtocolSelect(_groupId: string, itemId: string): void {
    const next = PROVIDER_API_PROTOCOLS.find((protocol) => protocol === itemId)
    if (next) props.draft.protocol = next
  }
</script>

<style scoped>
  .provider-fields {
    display: grid;
    gap: var(--klc-space-12);
    min-inline-size: 0;
  }

  .provider-fields__headers {
    display: grid;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .provider-fields__headers-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
  }

  .provider-fields__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .provider-fields__header-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--klc-space-8);
  }
</style>
