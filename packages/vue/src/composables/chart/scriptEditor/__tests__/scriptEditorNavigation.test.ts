/** 脚本编辑器导航适配测试：根页、详情页、幂等打开与返回关闭语义。 */
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { describe, expect, it, onTestFinished } from 'vitest'
import {
  backToScriptFiles,
  dismissScriptEditor,
  openScriptEditor,
  scriptEditorLayerOf,
  scriptEditorPageOf,
} from '../impl/scriptEditorNavigation.js'

function setup() {
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  onTestFinished(() => runtime.dispose())
  return runtime.service
}

describe('scriptEditorNavigation', () => {
  it('opens files root and editor detail idempotently', () => {
    const navigation = setup()
    openScriptEditor(navigation)
    expect(navigation.layers.value).toEqual([{ kind: 'scriptEditor' }])
    expect(scriptEditorPageOf(navigation.layers.value)).toBe('files')

    openScriptEditor(navigation)
    expect(navigation.layers.value).toHaveLength(1)

    openScriptEditor(navigation, { page: 'editor' })
    expect(navigation.layers.value).toEqual([
      { kind: 'scriptEditor' },
      { kind: 'scriptEditor', target: { page: 'editor' } },
    ])
    expect(scriptEditorLayerOf(navigation.layers.value)?.target).toEqual({ page: 'editor' })
    expect(scriptEditorPageOf(navigation.layers.value)).toBe('editor')

    openScriptEditor(navigation, { page: 'editor' })
    expect(navigation.layers.value).toHaveLength(2)
  })

  it('returns from detail to files and dismisses the whole editor stack', () => {
    const navigation = setup()
    openScriptEditor(navigation, { page: 'editor' })
    backToScriptFiles(navigation)
    expect(navigation.layers.value).toEqual([{ kind: 'scriptEditor' }])

    backToScriptFiles(navigation)
    expect(navigation.layers.value).toEqual([{ kind: 'scriptEditor' }])

    dismissScriptEditor(navigation)
    expect(navigation.layers.value).toEqual([])
    dismissScriptEditor(navigation)
    expect(navigation.layers.value).toEqual([])
  })
})
