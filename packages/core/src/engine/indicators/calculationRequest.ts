/**
 * 指标计算请求的唯一构造：默认参数、调用方覆盖与计算身份。
 *
 * 图表实例、Agent 预览与无头读取共用这一份换算；`calculationKey` 只在这里生成，
 * 调用方不再各自拼参数或默认值。
 */
import {
  type CalculationInputValue,
  type CalculationRequest,
  createLocalCalculationKey,
} from '../calculation/index.js'
import type { IndicatorMetadata } from './indicatorMetadata.js'

/**
 * 把参数值规范化为计算身份可编码的 JSON 值。
 *
 * 非 JSON 结构直接拒绝，避免不可编码的值悄悄进入计算键。
 */
function toCalculationInputValue(value: unknown): CalculationInputValue {
  if (value === null) return null
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return value
  }
  if (Array.isArray(value)) return value.map(toCalculationInputValue)
  if (typeof value === 'object') {
    const result: Record<string, CalculationInputValue> = {}
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toCalculationInputValue(nested)
    }
    return result
  }
  throw new TypeError(`Unsupported indicator parameter value: ${String(value)}`)
}

/**
 * 由指标运行时描述符生成一次计算请求。
 *
 * 输入快照由定义默认值与调用方覆盖合并而成；未声明的键不会进入请求。
 *
 * @param definitionId 指标定义名（注册表中的 `name`）
 * @param runtime 定义的计算运行时描述
 * @param overrides 实例或调用方给出的参数覆盖；缺省全部取定义默认值
 * @returns 冻结的计算请求，键由定义名与完整输入共同决定
 */
export function createIndicatorCalculationRequest(
  definitionId: string,
  runtime: NonNullable<IndicatorMetadata['runtime']>,
  overrides?: Readonly<Record<string, unknown>>,
): CalculationRequest {
  const inputs: Record<string, CalculationInputValue> = {}
  for (const [name, value] of Object.entries(runtime.defaultInputs)) {
    inputs[name] = toCalculationInputValue(overrides?.[name] ?? value)
  }
  return Object.freeze({
    key: createLocalCalculationKey({ definitionId, inputs }),
    definitionId,
    inputs: Object.freeze(inputs),
  })
}
