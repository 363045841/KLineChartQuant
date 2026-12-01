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
      sessionId: 'cn',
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
  // 品种规格过不了守卫时只归零 spec：标签 ID 是布局归档的持有者，不能整条记录作废
  it('保留标签身份并把不成立的品种规格归零', () => {
    const result = readWorkspaceTabs({
      tabs: [{ id: 'a', spec: { instrument: { id: 'x' } } }, { id: 'b', spec: null }],
      activeTabId: 'b',
    })

    expect(result?.tabs).toEqual([
      { id: 'a', spec: null },
      { id: 'b', spec: null },
    ])
    expect(result?.activeTabId).toBe('b')
  })

  it('身份不成立时整条记录判为无效', () => {
    expect(readWorkspaceTabs({ tabs: [{ spec: null }], activeTabId: '' })).toBeNull()
    expect(readWorkspaceTabs({ tabs: 'nope' })).toBeNull()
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
