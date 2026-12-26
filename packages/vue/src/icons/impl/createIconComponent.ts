/**
 * 将 Core 零框架 `KlcIconSpec` AST 编译为轻量无状态 Vue 组件。
 */
import {
  type KlcIconGrid,
  type KlcIconLeafNode,
  type KlcIconNode,
  type KlcIconSpec,
  resolveKlcLeafAttributes,
  resolveKlcMotionStyle,
  resolveKlcNodeClassName,
  resolveKlcRootSvgAttributes,
} from '@363045841yyt/klinechart-core/icons'
import { type Component, defineComponent, h, type VNode } from 'vue'
import { resolveIconSizeStyle } from './iconSize.js'

function renderLeafVNode(node: KlcIconLeafNode, grid: KlcIconGrid, key: string): VNode {
  return h(node.tag, { key, ...resolveKlcLeafAttributes(node, grid) })
}

function renderNodeVNode(node: KlcIconNode, grid: KlcIconGrid, index: number): VNode {
  if (node.tag === 'g') {
    const cls = resolveKlcNodeClassName(node)
    const style = resolveKlcMotionStyle(node, grid)
    return h(
      'g',
      {
        key: `g-${index}`,
        ...(cls ? { class: cls } : {}),
        ...(style ? { style } : {}),
      },
      node.children.map((child, childIdx) =>
        renderLeafVNode(child, grid, `g-${index}-${childIdx}`),
      ),
    )
  }
  return renderLeafVNode(node, grid, `n-${index}`)
}

/** 由 `KlcIconSpec` 生成可透传类名与属性的 Vue 函数式图标组件。 */
export function createKlcIconComponent(spec: KlcIconSpec): Component {
  const rootAttrs = resolveKlcRootSvgAttributes(spec)
  return defineComponent({
    name: `KlcIcon_${spec.id.replace(/[^a-zA-Z0-9]/g, '_')}`,
    inheritAttrs: false,
    props: {
      /** 显式图标尺寸；未传时沿用网格默认尺寸类。 */
      size: { type: Number, required: false },
    },
    setup:
      (props, { attrs }) =>
      () => {
        const { class: extraClass, style: extraStyle, ...restAttrs } = attrs
        const mergedClass = extraClass ? [rootAttrs.class, extraClass] : rootAttrs.class
        const sizeStyle = resolveIconSizeStyle(props.size)
        const style = sizeStyle && extraStyle ? [sizeStyle, extraStyle] : (sizeStyle ?? extraStyle)
        return h(
          'svg',
          {
            ...rootAttrs,
            ...restAttrs,
            ...(style ? { style } : {}),
            class: mergedClass,
          },
          spec.nodes.map((node, index) => renderNodeVNode(node, spec.grid, index)),
        )
      },
  })
}
