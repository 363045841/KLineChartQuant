// 会话标题生成契约：输入是首次运行的计划与首轮对话文本，输出是清洗后的标题。
import type { AgentRunPlan } from '../pi/types.js'

/** 一次自动标题生成请求。 */
export interface TitleGenerationInput {
  /** 首次运行冻结的计划；标题模型选择为「跟随运行模型」时使用它调用模型。 */
  readonly plan: AgentRunPlan
  /** 首条用户输入原文。 */
  readonly prompt: string
  /** 首个助手回答正文。 */
  readonly answer: string
}

/** 标题生成端口：宿主按设置选择模型并生成标题；不可用或失败返回 undefined。 */
export interface TitleGenerator {
  /**
   * 生成一个经过清洗的会话标题。
   * @param input 首次运行计划与首轮对话文本。
   * @returns 非空标题；模型返回不可用内容时返回 undefined。
   */
  generate(input: TitleGenerationInput): Promise<string | undefined>
}
