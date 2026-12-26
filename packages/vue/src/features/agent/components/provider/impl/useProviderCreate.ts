// Provider 新建流程：名称与连接在同一个表单内校验后原子创建。
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref } from 'vue'
import { useProviderConnectionForm } from './useProviderConnectionForm.js'

/** 管理新建提供商表单、校验错误与创建命令。 */
export function useProviderCreate(store: AgentProviderSettingsStore, copy: () => AgentCopy) {
  const validationError = ref('')
  const {
    draft,
    protocolOptions,
    addHeader,
    removeHeader,
    buildConnection,
  } = useProviderConnectionForm(() => null, copy)
  const providerError = computed(() => store.errors.provider)

  /** 提交名称与连接；成功返回新提供商标识。 */
  async function submit(): Promise<string | null> {
    store.clearError('provider')
    validationError.value = ''
    const built = buildConnection()
    if (!built.ok) {
      validationError.value = built.message
      return null
    }
    return store.createProvider(built.name, built.connection)
  }

  return {
    draft,
    protocolOptions,
    validationError,
    providerError,
    addHeader,
    removeHeader,
    submit,
  }
}
