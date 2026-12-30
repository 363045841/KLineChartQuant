/** 统一导航服务：History 快照通过串行写入保持唯一，验证入栈、回退、整体关闭与异步遍历竞态。 */
import { describe, expect, it } from 'vitest'
import { createNavigationService } from '../impl/createNavigationService.js'
import { parseNavigationLayers } from '../impl/historyState.js'
import { createMemoryNavigationHistory } from './memoryHistory.js'

describe('createNavigationService', () => {
  it('pushes layers and writes the full stack snapshot into history', async () => {
    const history = createMemoryNavigationHistory()
    const runtime = createNavigationService(history.port)
    try {
      runtime.service.push({ kind: 'settings' })
      runtime.service.push({ kind: 'settings', target: { page: 'theme' } })
      await history.settle()
      expect(runtime.service.layers.value).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'theme' } },
      ])
      expect(history.current()).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'theme' } },
      ])
    } finally {
      runtime.dispose()
    }
  })

  it('restores snapshots on popstate and replaces the top layer in place', async () => {
    const history = createMemoryNavigationHistory()
    const runtime = createNavigationService(history.port)
    try {
      runtime.service.push({ kind: 'settings' })
      runtime.service.push({ kind: 'settings', target: { page: 'theme' } })
      runtime.service.replace({ kind: 'settings', target: { page: 'colors' } })
      expect(history.size()).toBe(3)
      expect(history.current()).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'colors' } },
      ])
      runtime.service.pop()
      await history.settle()
      expect(runtime.service.layers.value).toEqual([{ kind: 'settings' }])
      expect(history.current()).toEqual([{ kind: 'settings' }])
    } finally {
      runtime.dispose()
    }
  })

  it('dismisses the target surface together with every layer above it', async () => {
    const history = createMemoryNavigationHistory()
    const runtime = createNavigationService(history.port)
    try {
      runtime.service.push({ kind: 'panel', panelId: 'agent' })
      runtime.service.push({ kind: 'agentSessions' })
      runtime.service.push({ kind: 'settings' })
      runtime.service.dismiss('panel')
      await history.settle()
      expect(runtime.service.layers.value).toEqual([])
      expect(history.current()).toEqual([])
    } finally {
      runtime.dispose()
    }
  })

  it('queues pushes behind a pending history traversal instead of racing popstate', async () => {
    const history = createMemoryNavigationHistory()
    const runtime = createNavigationService(history.port)
    try {
      runtime.service.push({ kind: 'symbolSearch', owner: 'owner-1' })
      runtime.service.dismiss('symbolSearch')
      runtime.service.push({ kind: 'settings' })
      runtime.service.push({ kind: 'settings', target: { page: 'connections' } })

      // 层栈立即收敛到最终目标，但历史回退未完成前后续压栈只能排队，不能提前写进旧历史项。
      expect(runtime.service.layers.value).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'connections' } },
      ])
      expect(history.current()).toEqual([
        { kind: 'symbolSearch', owner: 'owner-1' },
      ])

      await history.settle()
      expect(runtime.service.layers.value).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'connections' } },
      ])
      expect(history.current()).toEqual([
        { kind: 'settings' },
        { kind: 'settings', target: { page: 'connections' } },
      ])
      expect(history.size()).toBe(3)
    } finally {
      runtime.dispose()
    }
  })

  it.each([
    ['empty stack pop', () => ({ kind: 'pop' as const }), 'Cannot pop navigation layer'],
    ['missing dismiss target', () => ({ kind: 'dismiss' as const, layer: 'settings' as const }), 'not open'],
    ['empty stack replace', () => ({ kind: 'replace' as const }), 'Cannot replace the top navigation layer'],
  ])('fails explicitly on %s', async (_, action, message) => {
    const history = createMemoryNavigationHistory()
    const runtime = createNavigationService(history.port)
    try {
      const next = action()
      if (next.kind === 'pop') expect(() => runtime.service.pop()).toThrow(message)
      else if (next.kind === 'dismiss') {
        expect(() => runtime.service.dismiss(next.layer)).toThrow(message)
      } else {
        expect(() => runtime.service.replace({ kind: 'settings' })).toThrow(message)
      }
      await history.settle()
    } finally {
      runtime.dispose()
    }
  })

  it('rejects malformed persisted snapshots instead of guessing defaults', () => {
    expect(() =>
      parseNavigationLayers([{ kind: 'settings', target: { page: 'unknown-page' } }]),
    ).toThrow('Unknown settings page')
    expect(() => parseNavigationLayers([{ kind: 'commandPalette', extra: true }])).toThrow(
      'unexpected fields',
    )
    expect(() => parseNavigationLayers('not-an-array')).toThrow('kcqNavigation must be an array')
    expect(() => parseNavigationLayers([{ kind: 'mobileMenu', menu: 'unknown' }])).toThrow(
      'Unknown mobile menu',
    )
    expect(() =>
      parseNavigationLayers([{ kind: 'scriptEditor', target: { page: 'files' } }]),
    ).toThrow('Unknown script editor page')
    expect(() =>
      parseNavigationLayers([{ kind: 'scriptEditor', target: { page: 'editor', extra: true } }]),
    ).toThrow('unexpected target fields')
  })

  it('round-trips the mobile menu layer with its menu id', () => {
    expect(parseNavigationLayers([{ kind: 'mobileMenu', menu: 'drawings' }])).toEqual([
      { kind: 'mobileMenu', menu: 'drawings' },
    ])
  })

  it('round-trips the script editor root and detail layers', () => {
    expect(
      parseNavigationLayers([
        { kind: 'scriptEditor' },
        { kind: 'scriptEditor', target: { page: 'editor' } },
      ]),
    ).toEqual([{ kind: 'scriptEditor' }, { kind: 'scriptEditor', target: { page: 'editor' } }])
  })

  it('round-trips every Navigator dialog layer with optional targets', () => {
    expect(
      parseNavigationLayers([
        { kind: 'symbolSearch', owner: 'owner-1' },
        { kind: 'alertScriptSelector' },
        { kind: 'alertScriptSelector', target: { page: 'scripts', item: 'script-1' } },
        { kind: 'indicatorTemplate', owner: 'owner-2' },
        { kind: 'indicatorTemplate', owner: 'owner-2', target: { page: 'templates' } },
        { kind: 'drawingSettings', drawingId: 'd1' },
        { kind: 'drawingSettings', drawingId: 'd1', target: { page: 'style' } },
      ]),
    ).toEqual([
      { kind: 'symbolSearch', owner: 'owner-1' },
      { kind: 'alertScriptSelector' },
      { kind: 'alertScriptSelector', target: { page: 'scripts', item: 'script-1' } },
      { kind: 'indicatorTemplate', owner: 'owner-2' },
      { kind: 'indicatorTemplate', owner: 'owner-2', target: { page: 'templates' } },
      { kind: 'drawingSettings', drawingId: 'd1' },
      { kind: 'drawingSettings', drawingId: 'd1', target: { page: 'style' } },
    ])
  })
})
