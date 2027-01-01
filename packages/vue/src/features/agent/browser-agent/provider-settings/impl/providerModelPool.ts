// 跨 Provider 模型池投影：按 Provider 分组并排除停用项，供输入框与设置页共用。
import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
import {
  availableProviderModels,
  type ProviderModelSelection,
  type ProviderModelView,
  type ProviderSnapshot,
  type ProviderView,
} from '../../../agent-contracts.js'

/** 模型池中一个 Provider 及其可用模型。 */
interface ProviderModelPoolEntry {
  readonly provider: ProviderView
  readonly models: readonly ProviderModelView[]
}

/**
 * 从 Provider 快照派生模型池：模型集合减去停用偏好，按 Provider 分组并过滤空组。
 * @param snapshot Provider 快照；尚未加载时为 null。
 * @returns 按 Provider 分组的模型池。
 */
function providerModelPool(snapshot: ProviderSnapshot | null): readonly ProviderModelPoolEntry[] {
  return (snapshot?.providers ?? [])
    .map((provider) => ({
      provider,
      models: availableProviderModels(provider),
    }))
    .filter((entry) => entry.models.length > 0)
}

/**
 * 把模型池投影为下拉菜单分组，保留跨 Provider 的唯一选择。
 * @param snapshot Provider 快照；尚未加载时为 null。
 * @param selected 当前选择；null 表示未选择。
 * @returns 下拉菜单分组。
 */
export function providerModelPoolGroups(
  snapshot: ProviderSnapshot | null,
  selected: ProviderModelSelection | null,
): DropMenuGroup[] {
  return providerModelPool(snapshot).map(({ provider, models }) => ({
    id: provider.id,
    label: provider.name,
    items: models.map((model) => ({
      id: model.id,
      label: model.name,
      selection: 'radio',
      checked: selected?.providerId === provider.id && selected.modelId === model.id,
    })),
  }))
}

/**
 * 读取池内模型展示名；引用不在模型池内时显式失败。
 * @param snapshot Provider 快照。
 * @param selection 模型选择。
 * @returns 模型名称。
 */
export function providerModelName(
  snapshot: ProviderSnapshot | null,
  selection: ProviderModelSelection,
): string {
  const group = providerModelPool(snapshot).find(
    (entry) => entry.provider.id === selection.providerId,
  )
  const model = group?.models.find((entry) => entry.id === selection.modelId)
  if (!model) throw new Error('The selected model is not in the Provider model pool.')
  return model.name
}
