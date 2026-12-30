/**
 * 宿主桥协议公共校验：对象守卫供外壳与网络协议解析复用。
 */

/**
 * 判断值是否为普通对象。
 *
 * @param value - 待检查值
 * @returns 是否可按键访问的普通对象
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
