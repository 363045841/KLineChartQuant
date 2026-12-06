/** 参数编辑草稿：维护草稿值、可见参数与重置；可见性走通用设置条件。 */
import { settingVisible } from '@363045841yyt/klinechart-core'
import { computed, ref, watch } from 'vue'
import type { ParamsDraftInput, ParamValues } from '../types.js'

/** 创建参数草稿；弹窗打开或外部值变化时重新载入。 */
export function useParams(props: ParamsDraftInput) {
  const localValues = ref<ParamValues>({ ...props.values })
  const showDescription = ref(true)
  // 使用草稿值推导可见项，切换模式立即生效，并保留隐藏参数的编辑值。
  const visibleParams = computed(() =>
    props.params.filter((param) => settingVisible(param, localValues.value)),
  )

  watch(
    () => props.values,
    (values) => {
      localValues.value = { ...values }
    },
    { deep: true, immediate: true },
  )
  watch(
    () => props.visible,
    (visible) => {
      if (visible) localValues.value = { ...props.values }
    },
  )

  /** 写入单个参数的草稿值；非标量由领域校验拒绝，这里只收窄类型。 */
  function setValue(path: string, value: unknown): void {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      localValues.value[path] = value
    }
  }

  /** 将全部参数恢复为定义默认值。 */
  function onReset(): void {
    const defaults: ParamValues = {}
    for (const param of props.params) defaults[param.path] = param.default
    localValues.value = defaults
  }

  return { localValues, visibleParams, showDescription, setValue, onReset }
}
