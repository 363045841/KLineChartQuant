// 工作台按需连接 Agent，只有活动图表可以写入工具上下文。
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import type { ChartAgentClient } from '@vue-src/features/agent/browser-agent/host/impl/chart-agent-client.js'
import { AGENT_SETTINGS, useAgentSettings } from '@vue-src/features/agent/workspace/impl/useAgentSettings.js'
import { provide, shallowRef, watch } from 'vue'

/** 提供共享配置和客户端，打开设置不要求先挂载聊天面板。 */
export function provideWorkbenchAgentSettings(controller: () => ChartController | null, active: () => boolean): void {
  const client = shallowRef<ChartAgentClient>()
  watch([client, controller, active], ([current, chart, isActive]) => {
    if (isActive) current?.bindChartAgent(chart?.agent)
  }, { flush: 'sync' })

  provide(AGENT_SETTINGS, useAgentSettings(async () => {
    const { getChartAgentClient } = await import('@vue-src/features/agent/browser-agent/host/impl/agent-client.js')
    const current = getChartAgentClient()
    client.value = current
    return current
  }))
}
