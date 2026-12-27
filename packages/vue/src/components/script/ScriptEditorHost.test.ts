/**
 * 脚本编辑器宿主测试：compact 全屏与二级页面导航走同一套历史层，wide 保持双栏弹窗。
 */
import {
  backToScriptFiles,
  dismissScriptEditor,
  openScriptEditor,
  scriptEditorLayerOf,
  scriptEditorPageOf,
} from '@vue-src/composables/chart/scriptEditor/impl/scriptEditorNavigation.js'
import type { ScriptEditorDocument } from '@vue-src/composables/chart/scriptEditor/types.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import type { NavigationLayer } from '@vue-src/features/navigation/types.js'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { createEditorTabState } from '../../composables/chart/scriptEditor/__tests__/helpers/editorTabState.js'
import ScriptEditorHost from './ScriptEditorHost.vue'

const DOCUMENTS: readonly ScriptEditorDocument[] = [
  {
    id: 'test-file',
    kind: 'indicator',
    trusted: false,
    definition: { name: '测试指标' },
    source: '// test',
    revision: 1,
    identity: 'user',
    folder: '',
  },
]

function mountHost(width: number, initialLayers: readonly NavigationLayer[]) {
  const originalWidth = window.innerWidth
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  for (const layer of initialLayers) runtime.service.push(layer)
  const state = createEditorTabState()

  const HostHarness = defineComponent({
    setup() {
      const layer = computed(() => scriptEditorLayerOf(runtime.service.layers.value))
      const isOpen = computed(() => layer.value !== undefined)
      const page = computed(() => scriptEditorPageOf(runtime.service.layers.value))
      return () =>
        isOpen.value
          ? h(ScriptEditorHost, {
              mode: 'dialog',
              open: true,
              page: page.value,
              tabs: state.tabs,
              activeTabId: state.activeTabId,
              source: '// test',
              documents: DOCUMENTS,
              identity: 'user',
              trusted: false,
              theme: 'dark',
              onSelectTab: () => openScriptEditor(runtime.service, { page: 'editor' }),
              onOpenScript: () => openScriptEditor(runtime.service, { page: 'editor' }),
              onTreeAction: (action: { readonly type: string }) => {
                if (action.type === 'create-file' || action.type === 'copy-file') {
                  openScriptEditor(runtime.service, { page: 'editor' })
                }
              },
              'onUpdate:open': (value: boolean) => {
                if (!value) dismissScriptEditor(runtime.service)
              },
              onBack: () => backToScriptFiles(runtime.service),
            })
          : null
    },
  })

  const wrapper = mount(HostHarness, {
    attachTo: document.body,
    global: { provide: { [NAVIGATION_SERVICE]: runtime.service } },
  })
  onTestFinished(() => {
    wrapper.unmount()
    runtime.dispose()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
    document.body.replaceChildren()
  })
  return { wrapper, service: runtime.service }
}

describe('ScriptEditorHost responsive navigation', () => {
  it('uses fullscreen compact layout and switches files to editor detail through history layers', async () => {
    const { wrapper, service } = mountHost(390, [{ kind: 'scriptEditor' }])
    await flushPromises()
    const dialog = document.querySelector<HTMLDialogElement>('dialog.base-modal')
    expect(dialog?.classList.contains('base-modal--fullscreen')).toBe(true)
    expect(dialog?.querySelector('.script-editor-host__body')?.getAttribute('data-script-layout')).toBe(
      'compact',
    )
    const workspace = dialog?.querySelector<HTMLElement>('.script-workspace')
    expect(workspace?.dataset.scriptLayout).toBe('compact')
    expect(workspace?.dataset.scriptPage).toBe('files')
    expect(dialog?.querySelector('.script-workspace__activity')).not.toBeNull()
    expect(dialog?.querySelector('.script-workspace__main')?.getAttribute('aria-hidden')).toBe(
      'true',
    )
    expect(dialog?.querySelector('button[aria-label="收起文件目录"]')).toBeNull()

    dialog?.querySelector<HTMLButtonElement>('.script-files__file')?.click()
    await flushPromises()
    expect(service.layers.value).toEqual([
      { kind: 'scriptEditor' },
      { kind: 'scriptEditor', target: { page: 'editor' } },
    ])
    expect(workspace?.dataset.scriptPage).toBe('editor')
    expect(workspace?.querySelector('.script-files')?.classList.contains('is-collapsed')).toBe(true)
    expect(workspace?.querySelector('.script-workspace__main')?.getAttribute('aria-hidden')).toBeNull()
    const back = dialog?.querySelector<HTMLButtonElement>('button[aria-label="返回文件列表"]')
    expect(back).not.toBeNull()

    back?.click()
    await flushPromises()
    expect(service.layers.value).toEqual([{ kind: 'scriptEditor' }])
    expect(workspace?.dataset.scriptPage).toBe('files')

    const close = dialog?.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')
    close?.click()
    await flushPromises()
    expect(service.layers.value).toEqual([])
  })

  it('keeps the two-pane dialog on wide viewports without compact back navigation', async () => {
    mountHost(1000, [
      { kind: 'scriptEditor' },
      { kind: 'scriptEditor', target: { page: 'editor' } },
    ])
    await flushPromises()
    const dialog = document.querySelector<HTMLDialogElement>('dialog.base-modal')
    expect(dialog?.classList.contains('base-modal--fullscreen')).toBe(false)
    const workspace = dialog?.querySelector<HTMLElement>('.script-workspace')
    expect(workspace?.dataset.scriptLayout).toBe('wide')
    expect(workspace?.querySelector('.script-workspace__main')?.getAttribute('aria-hidden')).toBeNull()
    expect(dialog?.querySelector('button[aria-label="返回文件列表"]')).toBeNull()
    expect(document.body.querySelector('.script-editor-host__body')).not.toBeNull()
  })
})
