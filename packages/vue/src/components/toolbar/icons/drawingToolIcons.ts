/**
 * 绘图工具的展示图标投影表。
 *
 * 所有几何规格统一派生自 Core `KLC_ICON_SPECS`（`24×24` 原生网格、`1.5px` 光学主笔触、
 * 真透明空心控制圆环与金融语义景深微动效），不再维护重复手写 SVG。
 */

import { DRAWING_KIND_VALUES, type DrawingKind } from '@363045841yyt/klinechart-core/engine/drawing'
import {
  type KlcIconLeafNode,
  type KlcIconSpec,
  requireKlcIconSpec,
} from '@363045841yyt/klinechart-core/icons'
import { requireKlcIconComponent } from '@vue-src/icons/index.js'
import type { Component } from 'vue'

/** 端点控制圆环或节点圆的几何快照。 */
export interface DrawingIconDot {
  readonly cx: number
  readonly cy: number
  readonly r: number
  readonly hollow: boolean
}

/** 绘图图标结构摘要（供工具栏主工具投影与单测契约校验）。 */
export interface DrawingIconSpec {
  readonly paths: readonly string[]
  readonly dashedPaths?: readonly string[]
  readonly dots?: readonly DrawingIconDot[]
}

function projectDrawingIconSpec(klcSpec: KlcIconSpec): DrawingIconSpec {
  const paths: string[] = []
  const dashedPaths: string[] = []
  const dots: DrawingIconDot[] = []

  const collectLeaf = (leaf: KlcIconLeafNode): void => {
    if (leaf.tag === 'path') {
      if (leaf.dash) {
        dashedPaths.push(leaf.d)
      } else {
        paths.push(leaf.d)
      }
    } else if (leaf.tag === 'circle') {
      dots.push({
        cx: leaf.cx,
        cy: leaf.cy,
        r: leaf.r,
        hollow: !leaf.fillSolid,
      })
    }
  }

  for (const node of klcSpec.nodes) {
    if (node.tag === 'g') {
      node.children.forEach(collectLeaf)
    } else {
      collectLeaf(node)
    }
  }

  return {
    paths,
    ...(dashedPaths.length > 0 ? { dashedPaths } : {}),
    ...(dots.length > 0 ? { dots } : {}),
  }
}

/** 全部 `DrawingKind` 的结构摘要规格字典。 */
export const DRAWING_TOOL_ICON_SPECS: Readonly<Record<DrawingKind, DrawingIconSpec>> =
  Object.freeze(
    Object.fromEntries(
      DRAWING_KIND_VALUES.map((kind) => [kind, projectDrawingIconSpec(requireKlcIconSpec(kind))]),
    ) as Record<DrawingKind, DrawingIconSpec>,
  )

/** 全部 `DrawingKind` 的无状态 Vue 图标组件表。 */
export const DRAWING_TOOL_ICONS: Readonly<Record<DrawingKind, Component>> = Object.freeze(
  Object.fromEntries(
    DRAWING_KIND_VALUES.map((kind) => [kind, requireKlcIconComponent(kind)]),
  ) as Record<DrawingKind, Component>,
)
