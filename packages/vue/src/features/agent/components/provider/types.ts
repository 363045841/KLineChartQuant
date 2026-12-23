// Provider 设置组件层的导航视图、表单行与协议展示映射。
import {
  PROVIDER_API_PROTOCOLS,
  type ProviderApiProtocol,
} from '@vue-src/features/agent/agent-contracts.js'
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'

export type ProviderViewState =
  | { kind: 'overview' }
  | { kind: 'create' }
  | { kind: 'detail'; providerId: string }

export interface ProviderHeaderRow {
  key: string
  value: string
}

export interface ProviderConnectionFormDraft {
  name: string
  baseUrl: string
  protocol: ProviderApiProtocol
  apiKey: string
  headers: ProviderHeaderRow[]
}

/** 把协议值映射为当前界面语言的显示名。 */
export function providerProtocolLabel(protocol: ProviderApiProtocol, copy: AgentCopy): string {
  return protocol === 'openai-responses' ? copy.openAiResponses : copy.openAiCompletions
}

/** 生成协议下拉的全部选项，顺序由运行时协议表决定。 */
export function providerProtocolOptions(
  copy: AgentCopy,
): readonly { value: ProviderApiProtocol; label: string }[] {
  return PROVIDER_API_PROTOCOLS.map((value) => ({
    value,
    label: providerProtocolLabel(value, copy),
  }))
}
