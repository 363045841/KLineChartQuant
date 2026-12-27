/**
 * 源目录投影：把注册表快照与探测观测合成为唯一只读源视图。
 *
 * 展示能力只在这里解析一次；实时通道直接取 Provider 结构事实，不读探测。
 */
import { sourceServes } from '../../provider/capability.js'
import type {
  MarketDataProvider,
  SourceCapabilities,
  SourceCapabilityQuery,
} from '../../provider/types.js'
import type { StreamChannel, StreamTransports } from '../../stream/types.js'
import type { MarketProviderHealth, MarketRegistryState, MarketSourceView } from '../types.js'
import { participatesInSearch } from './policy.js'

/** 读取 Provider 实际装配的实时通道；键存在即支持。 */
function streamChannelsOf(streams: StreamTransports | undefined): ReadonlyArray<StreamChannel> {
  if (streams === undefined) return []
  return (Object.keys(streams) as StreamChannel[]).filter(
    (channel) => streams[channel] !== undefined,
  )
}

/** Agent 能力判定：声明满足，或声明缺失时已装配对应取数模块。 */
function servesCapability(
  provider: MarketDataProvider,
  capabilities: SourceCapabilities | undefined,
  capability: Exclude<SourceCapabilityQuery['capability'], 'option'>,
): boolean {
  const verdict = sourceServes({ source: capabilities }, { capability })
  if (verdict === 'yes') return true
  if (verdict === 'no') return false
  return capability === 'bars' ? provider.bars !== undefined : provider.timeShare !== undefined
}

/** 由注册表与健康快照派生全部源视图。 */
export function projectSourceViews(
  state: MarketRegistryState,
  health: Readonly<Record<string, MarketProviderHealth>>,
): ReadonlyArray<MarketSourceView> {
  return [...state.providers.values()].map((provider) => {
    const id = provider.source.id
    const observation = health[id]
    const policy = state.policies.get(id)
    if (policy === undefined) throw new Error(`Missing policy for source: ${id}`)
    const capabilities = observation?.observedCapabilities ?? provider.source.capabilities
    return {
      id,
      displayName: provider.source.displayName,
      ...(provider.source.description === undefined
        ? {}
        : { description: provider.source.description }),
      connectionId: provider.source.connectionId ?? id,
      enabled: policy.enabled,
      priority: policy.priority,
      catalog: provider.catalog !== undefined,
      searchable: provider.catalog !== undefined && participatesInSearch(policy),
      status: observation?.status ?? 'checking',
      ...(observation?.latencyMs === undefined ? {} : { latencyMs: observation.latencyMs }),
      ...(capabilities === undefined ? {} : { capabilities }),
      streams: streamChannelsOf(provider.streams),
      serves: {
        bars: servesCapability(provider, capabilities, 'bars'),
        timeShare: servesCapability(provider, capabilities, 'timeShare'),
      },
    }
  })
}
