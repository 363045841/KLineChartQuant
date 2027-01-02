/**
 * KCQ Hairline Precision 图标系统统一注册表与渲染入口（零框架耦合）。
 */
import { KLC_CHART_AND_RAIL_ICON_SPECS } from './impl/chartAndRailGlyphs.js'
import { KLC_DOCK_ICON_SPECS } from './impl/dockGlyphs.js'
import { KLC_DRAWING_ICON_SPECS } from './impl/drawingGlyphs.js'
import { refineKlcIconSpec } from './impl/refine.js'
import {
  applyKlcIconToSvgElement,
  createKlcIconSvgElement,
  renderKlcIconSvgString,
  resolveKlcGridStrokeWidth,
  resolveKlcLeafAttributes,
  resolveKlcMotionStyle,
  resolveKlcNodeClassName,
  resolveKlcRootSvgAttributes,
} from './impl/renderSvg.js'
import { KLC_UI_ICON_SPECS } from './impl/uiGlyphs.js'
import type { KlcIconSpec } from './types.js'

export type {
  KlcAccentTone,
  KlcCircleNode,
  KlcGroupNode,
  KlcIconCategory,
  KlcIconGrid,
  KlcIconLeafNode,
  KlcIconPresentation,
  KlcIconNode,
  KlcIconSpec,
  KlcLineNode,
  KlcMotionFx,
  KlcNodeStyle,
  KlcPathNode,
  KlcPolygonNode,
  KlcRectNode,
  KlcSemanticTone,
} from './types.js'
export {
  applyKlcIconToSvgElement,
  createKlcIconSvgElement,
  refineKlcIconSpec,
  renderKlcIconSvgString,
  resolveKlcGridStrokeWidth,
  resolveKlcLeafAttributes,
  resolveKlcMotionStyle,
  resolveKlcNodeClassName,
  resolveKlcRootSvgAttributes,
}

/** 全量图标规格有序列表（八大语义域全覆盖）。 */
export const KLC_ALL_ICON_SPECS: readonly KlcIconSpec[] = [
  ...KLC_DRAWING_ICON_SPECS,
  ...KLC_CHART_AND_RAIL_ICON_SPECS,
  ...KLC_UI_ICON_SPECS,
  ...KLC_DOCK_ICON_SPECS,
].map(refineKlcIconSpec)

/** 图标 ID 到规格的快速索引字典。 */
export const KLC_ICON_SPECS: Readonly<Record<string, KlcIconSpec>> = Object.freeze(
  Object.fromEntries(KLC_ALL_ICON_SPECS.map((spec) => [spec.id, spec])),
)

/** 按 ID 安全查询图标规格；不存在时返回 `undefined`。 */
export function getKlcIconSpec(id: string): KlcIconSpec | undefined {
  return KLC_ICON_SPECS[id]
}

/** 按 ID 获取必填图标规格；若缺失则立即抛出契约错误，杜绝静默空白图标。 */
export function requireKlcIconSpec(id: string): KlcIconSpec {
  const spec = KLC_ICON_SPECS[id]
  if (!spec) {
    throw new Error(`[klc-icons] 未注册的图标规格 ID: "${id}"`)
  }
  return spec
}
