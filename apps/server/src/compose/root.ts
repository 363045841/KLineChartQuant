/** Node 进程唯一组合根，拥有行情、指标读取、警报存储和脚本线程。 */
import {
  type AlertService,
  createAlertRuntime,
  createDefinitionRegistry,
  createIndicatorSeriesReader,
  createMarketRuntime,
  type EventStreamFactory,
  installBuiltinProviders,
  MarketDataContext,
  MarketDataProviderRegistry,
  systemClock,
} from '@363045841yyt/klinechart-core/node'
import type { ServerConfig } from '../config.js'
import { createSqliteAlertStore } from '../node/sqliteAlertStore.js'
import { composeScripts } from './scripts.js'

/** 装配服务并在初始化失败时释放已取得的资源。 */
export async function composeRoot(
  config: ServerConfig,
  fetchImpl: typeof fetch,
  openEventStream: EventStreamFactory,
  onError: (error: unknown) => void,
) {
  const registry = new MarketDataProviderRegistry()
  installBuiltinProviders(registry, { fetchImpl, openEventStream })
  for (const source of config.sources) registry.getRequired(source)
  const enabled = new Set(config.sources)
  for (const { source } of registry.getAll())
    registry.setConfig(source.id, { enabled: enabled.has(source.id) })

  const store = createSqliteAlertStore({ filename: config.databasePath, maxLogs: config.maxLogs })
  const market = new MarketDataContext(registry)
  const definitions = createDefinitionRegistry()
  const runtime = createMarketRuntime({ market, definitions, clock: systemClock })
  const indicators = createIndicatorSeriesReader({ runtime })

  let alerts: AlertService | undefined
  try {
    const service = await createAlertRuntime({ runtime, store, onError })
    alerts = service
    const scripts = await composeScripts(config, definitions, (id) =>
      service.rules.peek().some((rule) => rule.definitionId === id),
    )
    return {
      runtime,
      indicators,
      alerts: service,
      scripts,
      async dispose() {
        try {
          await service.dispose()
        } finally {
          scripts.dispose()
        }
      },
    }
  } catch (error) {
    if (alerts) await alerts.dispose().catch(() => undefined)
    runtime.dispose()
    definitions.dispose()
    market.dispose()
    await store.dispose()
    throw error
  }
}
