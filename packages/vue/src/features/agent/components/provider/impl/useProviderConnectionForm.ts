// Provider 连接表单草稿：名称与连接一起校验，只在保存边界序列化为命令输入。
import {
  PROVIDER_API_PROTOCOLS,
  type ProviderConnectionDraftInput,
  type ProviderView,
} from '@vue-src/features/agent/agent-contracts.js'
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
import { computed, reactive, watch } from 'vue'
import { type ProviderConnectionFormDraft, providerProtocolOptions } from '../types.js'

export type ProviderConnectionBuildResult =
  | { ok: true; name: string; connection: ProviderConnectionDraftInput }
  | { ok: false; message: string }

/** 把请求头行收敛为协议对象，空行忽略。 */
function headersFromRows(rows: ProviderConnectionFormDraft['headers']): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const row of rows) {
    const key = row.key.trim()
    if (!key && row.value === '') continue
    headers[key] = row.value
  }
  return headers
}

/** 比较两份请求头表，忽略键顺序。 */
function sameHeaders(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.hasOwn(right, key) && left[key] === right[key])
  )
}

/** 管理一份连接表单草稿、dirty 判定、请求头行与输入构建。 */
export function useProviderConnectionForm(
  source: () => ProviderView | null,
  copy: () => AgentCopy,
) {
  const draft = reactive<ProviderConnectionFormDraft>({
    name: '',
    baseUrl: '',
    protocol: PROVIDER_API_PROTOCOLS[0],
    apiKey: '',
    headers: [],
  })
  const sourceSignature = computed(() => {
    const provider = source()
    return provider
      ? `${provider.id}:${provider.name}:${provider.connectionRevision}`
      : ''
  })
  const protocolOptions = computed(() => providerProtocolOptions(copy()))
  const dirty = computed(() => {
    const provider = source()
    if (!provider) {
      return (
        draft.name.trim() !== '' ||
        draft.baseUrl.trim() !== '' ||
        draft.apiKey.trim() !== '' ||
        draft.headers.some((row) => row.key.trim() !== '' || row.value !== '') ||
        draft.protocol !== PROVIDER_API_PROTOCOLS[0]
      )
    }
    const connection = provider.connection
    if (draft.name.trim() !== provider.name) return true
    if (!connection) {
      return (
        draft.baseUrl.trim() !== '' ||
        draft.apiKey.trim() !== '' ||
        draft.headers.some((row) => row.key.trim() !== '' || row.value !== '') ||
        draft.protocol !== PROVIDER_API_PROTOCOLS[0]
      )
    }
    return (
      draft.apiKey.trim() !== '' ||
      draft.baseUrl.trim() !== connection.baseUrl ||
      draft.protocol !== connection.protocol ||
      !sameHeaders(headersFromRows(draft.headers), connection.headers)
    )
  })

  /** 用当前提供商快照重置草稿，并清空内存中的 API Key。 */
  function resetFromProvider(): void {
    const provider = source()
    const connection = provider?.connection
    draft.name = provider?.name ?? ''
    draft.baseUrl = connection?.baseUrl ?? ''
    draft.protocol = connection?.protocol ?? PROVIDER_API_PROTOCOLS[0]
    draft.apiKey = ''
    draft.headers = connection
      ? Object.entries(connection.headers).map(([key, value]) => ({ key, value }))
      : []
  }

  watch(sourceSignature, resetFromProvider, { immediate: true })

  /** 新增一行空的请求头编辑行。 */
  function addHeader(): void {
    draft.headers.push({ key: '', value: '' })
  }

  /** 移除指定位置的请求头编辑行。 */
  function removeHeader(index: number): void {
    draft.headers.splice(index, 1)
  }

  /** 校验并把当前草稿转换为名称与宿主连接输入。 */
  function buildConnection(): ProviderConnectionBuildResult {
    const name = draft.name.trim()
    if (!name) return { ok: false, message: copy().nameRequired }
    const baseUrl = draft.baseUrl.trim()
    if (!baseUrl) return { ok: false, message: copy().baseUrlRequired }
    const headers: Record<string, string> = {}
    for (const row of draft.headers) {
      const key = row.key.trim()
      if (!key && row.value === '') continue
      if (!key || row.value === '') return { ok: false, message: copy().headerRequired }
      if (Object.hasOwn(headers, key)) return { ok: false, message: copy().headerDuplicate }
      headers[key] = row.value
    }
    const apiKey = draft.apiKey.trim()
    return {
      ok: true,
      name,
      connection: {
        baseUrl,
        headers,
        protocol: draft.protocol,
        ...(apiKey ? { apiKey } : {}),
      },
    }
  }

  return {
    draft,
    dirty,
    protocolOptions,
    addHeader,
    removeHeader,
    buildConnection,
    resetFromProvider,
  }
}
