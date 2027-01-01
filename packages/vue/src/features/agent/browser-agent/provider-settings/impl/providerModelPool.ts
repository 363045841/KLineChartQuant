import { availableProviderModels } from '../../../agent-contracts.js'

// 跨 Provider 模型池投影：按 Provider 分组并排除停用项，供输入框与设置页共用。
import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
import type {
  ProviderModelSelection,
  ProviderModelView,
  ProviderSnapshot,
  ProviderView,
} from '../../../agent-contracts.js'

/** 模型池中一个 Provider 及其可用模型。 */
interface ProviderModelPoolEntry {
  readonly provider: ProviderView
  readonly models: readonly ProviderModelView[]
}

/**
 * 从 Provider 快照派生模型池：模型集合减去停用黑名单，按 Provider 分组并过滤空组。
 * @param snapshot Provider 快照；尚未加载时为 null。
 * @returns 按 Provider 顺序排列的可用模型组。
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
 * 把模型池投影成 DropMenu 分组；每个 Provider 一组，模型为单选条目。
 * @param snapshot Provider 快照。
 * @param selected 当前选中模型；null 表示没有选中任何池内模型。
 * @returns DropMenu 可直接消费的分组列表。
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
      checked: selected?.providerId === provider.id && selected.modelId === model.id,
      selection: 'radio',
    })),
  }))
}

/**
 * 读取模型池中某模型在界面上显示的名称；选择不在池内时显式失败，不返回替代值。
 * @param snapshot Provider 快照。
 * @param selection 已选模型引用。
 * @returns 模型名称。
 */
export function providerModelName(
  snapshot: ProviderSnapshot | null,
  selection: ProviderModelSelection,
): string {
  const entry = providerModelPool(snapshot).find(
    ({ provider }) => provider.id === selection.providerId,
  )
  const model = entry?.models.find((candidate) => candidate.id === selection.modelId)
  if (!model) throw new Error('The selected model is not in the Provider model pool.')
  return model.name
}
