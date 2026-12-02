/**
 * 整帧重发判定：看数据形状，不看序号连续性。
 */
import { describe, expect, it } from 'vitest'

import { needsFullFrame } from '../impl/fullFrame.js'

describe('needsFullFrame', () => {
  it.each([
    { name: '首次运行必须整帧', applied: undefined, kind: 'update' as const, start: 0, expected: true },
    { name: '整体替换必须整帧', applied: 100, kind: 'replace' as const, start: 0, expected: true },
    { name: 'reset 必须整帧', applied: 100, kind: 'reset' as const, start: 0, expected: true },
    { name: '补丁基点超出已应用长度时整帧', applied: 100, kind: 'update' as const, start: 120, expected: true },
    { name: '补丁基点在范围内可增量', applied: 100, kind: 'update' as const, start: 99, expected: false },
    { name: '追加可增量', applied: 100, kind: 'append' as const, start: 100, expected: false },
    { name: '修订号跳号不影响判定', applied: 100, kind: 'update' as const, start: 10, expected: false },
  ])('$name', ({ applied, kind, start, expected }) => {
    expect(needsFullFrame(applied, { kind, start })).toBe(expected)
  })
})
