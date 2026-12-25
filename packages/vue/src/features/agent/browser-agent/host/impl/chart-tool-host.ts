/**
 * 页面侧图表工具端口：把当前绑定的图表能力声明给宿主，并在宿主调用时执行。
 *
 * 工具定义仍来自 Core 的目录，这里只负责「序列化描述」与「执行 + 统一失败投影」，
 * 不复制工具的业务逻辑；除取消外任何异常都收敛成模型可见的失败结果。
 */

import type { RuntimeToolResult } from '@363045841yyt/klinechart-agent-runtime'
import { toolFailureResult } from '@363045841yyt/klinechart-agent-runtime'
import type {
  AgentClientToolHost,
  AgentToolMetadata,
  ChartToolDescriptor,
} from '@363045841yyt/klinechart-agent-runtime/browser'
import {
  type AgentChartToolExecution,
  AgentRuntimeError,
} from '@363045841yyt/klinechart-agent-runtime/browser'
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import type { ChartAgentController } from '@363045841yyt/klinechart-core/controllers'
import {
  CHART_TOOL_METADATA,
  createChartToolCatalog,
} from '@363045841yyt/klinechart-core/controllers'
import { toAgentErrorView } from '../../../agent-error-view.js'

/** 页面图表工具端口。 */
export class ChartToolHost implements AgentClientToolHost {
  private agent: ChartAgentController | null = null

  /** 绑定或解绑当前图表的 Agent controller。 */
  bind(agent: ChartAgentController | null | undefined): void {
    this.agent = agent ?? null
  }

  /** 当前绑定的 controller；图表未就绪时为 null。 */
  get bound(): ChartAgentController | null {
    return this.agent
  }

  /** 未绑定图表时只提供静态契约，工具设置界面仍能看到清单。 */
  metadata(): readonly AgentToolMetadata[] {
    return CHART_TOOL_METADATA.map((tool) => ({
      name: tool.name,
      label: tool.label,
      description: tool.description,
      effect: tool.effect,
    }))
  }

  /** 只有绑定图表后才能给出可执行定义；宿主按这份清单组装运行工具表。 */
  catalog(): readonly ChartToolDescriptor[] {
    const agent = this.agent
    if (!agent) return []
    return createChartToolCatalog(agent.tools).map((tool) => ({
      name: tool.name,
      label: tool.label,
      description: tool.description,
      effect: tool.effect,
      parameters: tool.parameters,
    }))
  }

  /** 执行一次图表工具；预检、业务与未知异常都投影成失败信封，取消继续外抛。 */
  async execute(execution: AgentChartToolExecution): Promise<RuntimeToolResult> {
    try {
      execution.signal.throwIfAborted()
      const agent = this.agent
      if (!agent)
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
          'The chart for this Agent tool is not available.',
        )
      const tool = createChartToolCatalog(agent.tools).find(
        (candidate) => candidate.name === execution.toolName,
      )
      if (!tool)
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.TOOL_NOT_ALLOWED,
          `Agent tool '${execution.toolName}' is not available on this chart.`,
        )
      const result = await tool.execute(execution.input, {
        signal: execution.signal,
        progress: () => undefined,
      })
      execution.signal.throwIfAborted()
      return result
    } catch (error) {
      if (execution.signal.aborted) throw error
      return toolFailureResult(toAgentErrorView(error))
    }
  }
}
