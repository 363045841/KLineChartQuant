/** 脚本计算输出的读取辅助：绘图对象挂在 series 上，测试统一从这里取。 */

/** 判断是否为非空对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * 读取一次脚本计算输出中的绘图对象。
 *
 * @param result CalculationOutput（`{ series, alerts }`）
 * @returns 绘图对象列表；没有输出时为空数组
 */
export function readDrawings(result: unknown): readonly unknown[] {
  if (!isRecord(result)) return []
  const { series } = result
  if (!isRecord(series)) return []
  const { drawings } = series
  return Array.isArray(drawings) ? drawings : []
}
