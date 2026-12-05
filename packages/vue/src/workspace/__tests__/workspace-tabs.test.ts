/**
 * 标签顺序与标题派生的纯函数回归：只验证纯计算，不触碰 IndexedDB 与 Vue。
 */

import type { SymbolSpec } from '@363045841yyt/klinechart-core'
import { describe, expect, it } from 'vitest'
import { readWorkspaceTabs, reorderTabs, tabLabelForSpec } from '../impl/workspace-tabs.js'
import type { WorkspaceTab } from '../types.js'

/** 造一份带品种名称的图表品种描述。 */
function spec(symbol: string, name: string): SymbolSpec {
  return {
    instrument: {
      id: symbol,
      source: 'ths',
      symbol,
      name,
      instrumentType: 'stock',
      exchange: 'SSE',
      marketModelId: 'cn',
      capabilities: {},
    },
  }
}

/** 造一批只带身份的标签，顺序即参数顺序。 */
function tabs(...ids: string[]): ReadonlyArray<WorkspaceTab> {
  return ids.map((id) => ({ id, spec: null }))
}

/** 取出 id 序列，便于比对顺序。 */
function ids(value: ReadonlyArray<WorkspaceTab>): string[] {
  return value.map((tab) => tab.id)
}

describe('readWorkspaceTabs', () => {
  it('保留旧品种记录和无效的活动 ID，等待用户明确选择', () => {
    const oldSpec = { instrument: { id: 'x' } }
    const result = readWorkspaceTabs({
      tabs: [{ id: 'a', spec: oldSpec }, { id: 'b' }],
      activeTabId: 'missing',
    })

    expect(result?.tabs).toEqual([
      { id: 'a', spec: oldSpec },
      { id: 'b' },
    ])
    expect(result?.activeTabId).toBe('missing')
  })

  it('身份不成立时整条记录判为无效', () => {
    expect(readWorkspaceTabs({ tabs: [{ spec: null }], activeTabId: '' })).toBeNull()
    expect(readWorkspaceTabs({ tabs: 'nope' })).toBeNull()
    expect(readWorkspaceTabs({ tabs: [{ id: 'a' }, { id: 'a' }], activeTabId: 'a' })).toBeNull()
  })
})

describe('reorderTabs', () => {
  it.each([
    ['向后插在目标之后', 'a', 'b', 'after', ['b', 'a', 'c']],
    ['向前插在目标之前', 'c', 'a', 'before', ['c', 'a', 'b']],
    ['向后插在目标之前', 'a', 'c', 'before', ['b', 'a', 'c']],
    ['向前插在目标之后', 'c', 'a', 'after', ['a', 'c', 'b']],
  ] as const)('%s，保留标签对象且不改动原数组', (_label, tabId, targetId, placement, expected) => {
    const source = tabs('a', 'b', 'c')
    const result = reorderTabs(source, tabId, targetId, placement)

    expect(ids(result)).toEqual(expected)
    expect(ids(source)).toEqual(['a', 'b', 'c'])
    expect(result.find((tab) => tab.id === tabId)).toBe(source.find((tab) => tab.id === tabId))
  })

  it.each([
    ['落点是自己', 'a', 'a', 'before'],
    ['被移动的标签不存在', 'x', 'a', 'before'],
    ['落点标签不存在', 'a', 'x', 'after'],
    ['位置没有实际变化', 'b', 'c', 'before'],
  ] as const)('%s时原样返回，调用方据此跳过落盘', (_label, tabId, targetId, placement) => {
    const source = tabs('a', 'b', 'c')

    expect(reorderTabs(source, tabId, targetId, placement)).toBe(source)
  })
})

describe('tabLabelForSpec', () => {
  it.each([
    ['空标签页', null, '新图表'],
    ['品种有名称', spec('600519', '贵州茅台'), '600519 · 贵州茅台'],
    ['名称就是代码', spec('BTCUSDT', 'BTCUSDT'), 'BTCUSDT'],
  ] as const)('%s时标题为 %s', (_label, value, expected) => {
    expect(tabLabelForSpec(value)).toBe(expected)
  })
})
