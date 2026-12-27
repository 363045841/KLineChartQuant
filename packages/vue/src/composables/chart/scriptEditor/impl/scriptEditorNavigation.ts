/**
 * 脚本编辑器与统一导航服务的适配：页面状态完全由导航层栈派生。
 */
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/types.js'
import type { ScriptEditorPage, ScriptEditorTarget } from '../types.js'

export type ScriptEditorLayer = Extract<NavigationLayer, { kind: 'scriptEditor' }>

/**
 * 读取层栈中最上方的脚本编辑器层。
 *
 * @param layers - 当前导航层栈快照
 * @returns 脚本编辑器层；未打开时返回 undefined
 */
export function scriptEditorLayerOf(
  layers: readonly NavigationLayer[],
): ScriptEditorLayer | undefined {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer?.kind === 'scriptEditor') return layer
  }
  return undefined
}

/**
 * 打开脚本编辑器根页或直接进入编辑详情页。
 *
 * 根层用于文件列表，target 层用于编辑页；重复打开同一阶段是幂等操作。
 *
 * @param navigation - 统一导航服务
 * @param target - 省略打开文件列表；传入进入编辑页
 */
export function openScriptEditor(
  navigation: NavigationService,
  target?: ScriptEditorTarget,
): void {
  if (!scriptEditorLayerOf(navigation.layers.value)) {
    navigation.push({ kind: 'scriptEditor' })
  }
  if (target === undefined) return
  const current = scriptEditorLayerOf(navigation.layers.value)
  if (current?.target?.page === target.page) return
  navigation.push({ kind: 'scriptEditor', target })
}

/**
 * 关闭整个脚本编辑器（包含文件列表与详情层）。
 *
 * @param navigation - 统一导航服务
 */
export function dismissScriptEditor(navigation: NavigationService): void {
  if (scriptEditorLayerOf(navigation.layers.value)) navigation.dismiss('scriptEditor')
}

/**
 * 从编辑详情页返回文件列表。
 *
 * @param navigation - 统一导航服务
 */
export function backToScriptFiles(navigation: NavigationService): void {
  if (scriptEditorLayerOf(navigation.layers.value)?.target) navigation.pop()
}

/**
 * 派生当前脚本编辑器页面阶段。
 *
 * @param layers - 当前导航层栈快照
 * @returns 根层为 files，带 target 为 editor；未打开时返回 files
 */
export function scriptEditorPageOf(layers: readonly NavigationLayer[]): ScriptEditorPage {
  return scriptEditorLayerOf(layers)?.target ? 'editor' : 'files'
}
