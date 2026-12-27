// 运行模式 section：把本次运行冻结的权限模式作为 Pi 原生 PromptSection 告诉模型。
import { type PromptSection, section } from '@earendil-works/pi-durable'
import type { AgentRunMode } from '../../contracts/ui.js'

/** section key；同时作为 Pi 写入历史的 XML 标签名 `<mode>...</mode>`。 */
const MODE_SECTION_KEY = 'mode'

/** 每种模式给模型的明确说明；只描述当前模式，不再在两套模式间猜状态。 */
const MODE_SECTION_TEXT: Record<AgentRunMode, string> = {
  plan:
    'Current mode: plan (read-only). State-changing tools are rejected; investigate the request, propose the exact change, and let the user switch to Build mode. Never claim a change you did not make.',
  build:
    'Current mode: build. State-changing tools apply changes when you call them; apply changes deliberately, verify the result, and never claim a change you did not make.',
}

/**
 * 创建当前模式的 Pi PromptSection。
 *
 * 每次请求 Pi 都会重新渲染 section：内容未变不会追加历史，模式切换时只写入一条只含
 * `<mode>` 的最小 `pi.system` 条目，不重建系统提示词和工具声明前缀。
 *
 * @param mode 本次运行冻结的权限模式。
 * @returns 供会话扩展装载的带标签 section。
 */
export function createModeSection(mode: AgentRunMode): PromptSection {
  const text = MODE_SECTION_TEXT[mode]
  return section(MODE_SECTION_KEY, () => text)
}
