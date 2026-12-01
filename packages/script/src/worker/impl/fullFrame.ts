/**
 * 整帧重发判定：增量补丁只在 Worker 既有序列能接上时才用。
 *
 * 修订号是宿主自增序号，合并窗口会丢弃中间版本让序号跳号；跳号不代表数据断裂，
 * 所以复位看数据形状，不看序号是否连续。
 */
import type { ComputeChange } from '@363045841yyt/klinechart-plot-contracts'

/**
 * 判断一次运行是否需要整帧重发。
 *
 * @param applied - Worker 当前已应用的 K 线根数；尚未运行过为 undefined
 * @param change - 本次数据变化
 * @returns 需要整帧重发时为 true
 */
export function needsFullFrame(
  applied: number | undefined,
  change: Pick<ComputeChange, 'kind' | 'start'>,
): boolean {
  if (applied === undefined) return true
  if (change.kind === 'reset' || change.kind === 'replace') return true
  return change.start > applied
}
