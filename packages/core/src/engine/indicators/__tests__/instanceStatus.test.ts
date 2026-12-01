/**
 * 指标实例状态：唯一推导函数的真值表。
 *
 * 状态只由「当前计算身份是否已有已提交结果」与结果错误决定，
 * 计算任务是否在跑、行情是否在刷新都不进入推导。
 */
import { describe, expect, it } from 'vitest'
import {
  INDICATOR_INSTANCE_STATUS,
  type IndicatorInstanceState,
  READY_INDICATOR_STATE,
  resolveIndicatorState,
} from '../instances/api/indicatorRenderBinding.js'

describe('indicator instance state', () => {
  it.each<[boolean, string | null, IndicatorInstanceState]>([
    [false, null, { status: INDICATOR_INSTANCE_STATUS.loading }],
    [true, null, { status: INDICATOR_INSTANCE_STATUS.ready }],
    [true, 'invalid plot', { status: INDICATOR_INSTANCE_STATUS.error, error: 'invalid plot' }],
    // 有错误只可能来自已提交结果；没有结果的等待先于错误。
    [false, 'stale', { status: INDICATOR_INSTANCE_STATUS.loading }],
  ])('hasResult=%s error=%s 只落三态之一', (hasResult, error, expected) => {
    expect(resolveIndicatorState(hasResult, error)).toEqual(expected)
  })

  it('就绪态复用同一份冻结快照', () => {
    expect(resolveIndicatorState(true, null)).toBe(READY_INDICATOR_STATE)
  })
})
