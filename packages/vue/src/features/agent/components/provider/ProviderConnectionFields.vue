<!-- 提供商连接表单字段：名称、协议、Base URL、API Key 与请求头行编辑。 -->
<template>
  <div class="settings-form-fields">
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
        :trigger-value="protocolLabel"
        :label="text.apiProtocol"
        :groups="protocolGroups"
        :tooltip="false"
        @select="onProtocolSelect"
      />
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

    <div class="settings-form-fields">
      <div class="provider-headers__head">
        <span class="form-label">{{ text.additionalHeaders }}</span>
        <BaseButton size="inline" @click="emit('addHeader')">{{ text.addHeader }}</BaseButton>
      </div>
      <div
        v-for="(row, index) in draft.headers"
        :key="index"
        class="provider-header-row"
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
  import '@vue-src/components/common/form/form-label.css'
  import '@vue-src/components/settings/impl/settings-page.css'

  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import {
    PROVIDER_API_PROTOCOLS,
    type ProviderApiProtocol,
  } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { IconX } from '@vue-src/icons/index.js'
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
  const protocolLabel = computed(() => providerProtocolLabel(props.draft.protocol, text.value))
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
  .provider-headers__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
  }

  .provider-header-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--klc-space-8);
  }
</style>
