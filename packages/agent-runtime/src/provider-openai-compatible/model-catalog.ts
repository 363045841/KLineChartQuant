// OpenAI-compatible 模型目录的能力解析；返回声明后的能力，展示转换由宿主归一化完成。
import type { ModelInputModality } from '@earendil-works/pi-ai'
import {
  PROVIDER_INPUT_MODALITIES,
  PROVIDER_REASONING_EFFORTS,
  type ProviderReasoningEffort,
} from '../contracts/provider.js'
import type { ProviderCatalogModel as ProtocolCatalogModel } from './protocol.js'

const MAX_CATALOG_MODELS = 2_000
const MAX_MODEL_ID_LENGTH = 256

/** 已校验的 Provider 模型能力；保留目录是否声明输入模态，供刷新时与用户声明合并。 */
export interface NormalizedProviderCatalogModel
  extends Omit<ProtocolCatalogModel, 'inputModalities'> {
  reasoningEfforts: readonly ProviderReasoningEffort[]
  inputModalities?: readonly ModelInputModality[]
}

/** 判断未知值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 提取合法的正整数能力值。 */
function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/** 解析模型声明的思考强度。 */
function reasoningCapabilities(
  value: unknown,
): Pick<NormalizedProviderCatalogModel, 'reasoningEfforts' | 'defaultReasoningEffort'> {
  if (!isRecord(value) || !Array.isArray(value.supported_efforts)) {
    return { reasoningEfforts: [] }
  }
  const supportedEfforts = value.supported_efforts
  const reasoningEfforts = PROVIDER_REASONING_EFFORTS.filter((effort) =>
    supportedEfforts.includes(effort),
  )
  const defaultReasoningEffort =
    typeof value.default_effort === 'string' &&
    reasoningEfforts.includes(value.default_effort as ProviderReasoningEffort)
      ? (value.default_effort as ProviderReasoningEffort)
      : undefined
  return { reasoningEfforts, defaultReasoningEffort }
}

/**
 * 读取目录中显式声明的输入模态。
 * OpenRouter 等兼容实现可能在 `architecture.input_modalities` 或顶层 `input_modalities` 声明；
 * 只采纳我们支持的 text/image，未声明时保留 undefined 供调用方决定来源。
 * @param model 目录中的原始模型条目。
 * @returns 归一后的声明模态；未声明时为 undefined。
 */
function parseDeclaredInputModalities(
  model: Record<string, unknown>,
): readonly ModelInputModality[] | undefined {
  const architecture = isRecord(model.architecture) ? model.architecture : undefined
  const raw =
    architecture?.input_modalities !== undefined
      ? architecture.input_modalities
      : model.input_modalities
  if (raw === undefined) return undefined
  if (!Array.isArray(raw)) throw new TypeError('The Provider returned an invalid model catalog.')
  for (const entry of raw) {
    if (typeof entry !== 'string') {
      throw new TypeError('The Provider returned an invalid model catalog.')
    }
  }
  return PROVIDER_INPUT_MODALITIES.filter(
    (modality) => modality === 'text' || raw.includes(modality),
  )
}

/**
 * 校验 Provider `/models` 响应并保留模型运行能力。
 * @param value Provider 返回的 JSON 对象。
 * @returns 归一后的目录模型；未声明的输入模态保持缺省。
 */
export function parseProviderModelCatalog(value: unknown): NormalizedProviderCatalogModel[] {
  if (!isRecord(value) || !Array.isArray(value.data)) {
    throw new TypeError('The Provider returned an invalid model catalog.')
  }
  const unique = new Map<string, NormalizedProviderCatalogModel>()
  for (const item of value.data) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    const id = item.id.trim()
    if (!id || id.length > MAX_MODEL_ID_LENGTH) continue
    const rawName = typeof item.name === 'string' ? item.name.trim() : ''
    const topProvider = isRecord(item.top_provider) ? item.top_provider : undefined
    const inputModalities = parseDeclaredInputModalities(item)
    unique.set(id, {
      id,
      name: rawName.slice(0, MAX_MODEL_ID_LENGTH) || id,
      contextWindow:
        positiveInteger(topProvider?.context_length) ?? positiveInteger(item.context_length),
      maxOutputTokens: positiveInteger(topProvider?.max_completion_tokens),
      ...reasoningCapabilities(item.reasoning),
      ...(inputModalities === undefined ? {} : { inputModalities }),
    })
    if (unique.size >= MAX_CATALOG_MODELS) break
  }
  if (unique.size === 0) throw new TypeError('The Provider returned an empty model catalog.')
  return [...unique.values()].sort((left, right) => left.id.localeCompare(right.id))
}
