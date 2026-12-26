<!-- 设置项目标原语：渲染真实标签并登记 itemId，供设置窗口定位、聚焦与高亮。 -->
<template>
  <component
    :is="tag"
    ref="element"
    :data-settings-item="itemId || undefined"
    :data-settings-item-bleed="fullBleed ? undefined : 'false'"
    v-bind="$attrs"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
  import { inject, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
  import { SETTINGS_TARGET_HOST } from './settingsTargets.js'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      /** 页面内稳定设置项 ID；为空时不参与跳转定位。 */
      itemId?: string
      /** 渲染的真实标签名或组件。 */
      tag?: string
      /** 行级目标纵向铺满设置详情区；网格卡片等自有盒模型的目标关闭。 */
      fullBleed?: boolean
    }>(),
    { itemId: '', tag: 'div', fullBleed: true },
  )
  const host = inject(SETTINGS_TARGET_HOST, null)
  const element = useTemplateRef<HTMLElement>('element')
  let unregister: (() => void) | null = null

  /** 注销旧节点，确保同一设置项只保留当前 DOM 元素。 */
  function unbind(): void {
    unregister?.()
    unregister = null
  }

  /** 向设置窗口登记当前节点；无窗口上下文时只渲染 DOM。 */
  function bind(): void {
    unbind()
    if (!host || !props.itemId || !element.value) return
    unregister = host.register(props.itemId, element.value)
  }

  onMounted(bind)
  watch([() => props.itemId, element], bind, { flush: 'post' })
  onBeforeUnmount(unbind)
</script>
