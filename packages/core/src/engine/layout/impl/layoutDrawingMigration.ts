/**
 * 旧布局文档的图元版本迁移：把 v6/v7 图元翻译成当前 v8 形状。
 *
 * 只在布局存储边界调用一次；运行时和渲染层只认识迁移后的图元。
 */
import { DEFAULT_DRAWING_STROKE, multiplyAlpha, withAlpha } from '@/foundation/tokens/index.js'
import type { DrawingStyle } from '@/foundation/plugin/index.js'
import {
  type DrawingKind,
  type DrawingLabel,
  type DrawingLabels,
  type DrawingObject,
  migrateDrawingParams,
} from '../../drawing/index.js'
import { findDrawingType } from '../../drawing/shape/registry.js'
import { resolveDrawingStyle } from '../../drawing/shape/style.js'

/** 使用档位标签的 Fib 种类。 */
const FIB_KINDS: ReadonlySet<DrawingKind> = new Set<DrawingKind>([
  'fib-retracement',
  'fib-extension',
  'fib-extension-trend',
])

/** v7 之前没有填充透明度的默认值。 */
const LEGACY_FILLED_KINDS: ReadonlySet<string> = new Set<string>([
  'rectangle',
  'triangle',
  'ellipse',
  'circle',
  'rotatedrect',
  'parallel-channel',
  'flat-line',
  'disjoint-channel',
  'regression-channel',
])

/** 旧 Fib 参数里的档位数组；形状不符时返回 null。 */
function readLevels(params: Readonly<Record<string, unknown>>): ReadonlyArray<unknown> | null {
  const levels = params.levels
  return Array.isArray(levels) ? levels : null
}

/** 读取档位条目的有限比例，供旧标签比例映射到数组索引。 */
function readRatio(entry: unknown): number | undefined {
  if (typeof entry !== 'object' || entry === null || !('ratio' in entry)) return undefined
  const ratio = entry.ratio
  return typeof ratio === 'number' && Number.isFinite(ratio) ? ratio : undefined
}

/** 建立旧比例到新索引的映射；只认带有限比例的对象。 */
function ratioIndex(levels: ReadonlyArray<unknown>): ReadonlyMap<number, number> {
  const index = new Map<number, number>()
  for (const [position, entry] of levels.entries()) {
    const ratio = readRatio(entry)
    if (ratio !== undefined) index.set(ratio, position)
  }
  return index
}

/**
 * 把旧的 `level:<ratio>` 标签改写成 `level:<index>`。
 *
 * @param labels 旧标签表
 * @param levels 迁移后的档位数组
 * @returns 新标签表；不存在的比例对应标签会被移除
 */
function remapLevelLabels(
  labels: DrawingLabels | undefined,
  levels: ReadonlyArray<unknown>,
): DrawingLabels | undefined {
  if (!labels) return labels
  const index = ratioIndex(levels)
  const next: Record<string, DrawingLabel> = {}
  for (const [target, value] of Object.entries(labels)) {
    if (value === undefined) continue
    if (!target.startsWith('level:')) {
      next[target] = value
      continue
    }
    const ratio = Number(target.slice('level:'.length))
    const position = index.get(ratio)
    if (position !== undefined) next[`level:${position}`] = value
  }
  return next as DrawingLabels
}

/** 旧 Fib 参数没有显示开关；新形状一定有 `showRatios`。 */
function isLegacyFibParams(params: Readonly<Record<string, unknown>>): boolean {
  return params.showRatios === undefined
}

/** 迁移单个 Fib 图元的参数与标签；不是旧形状时原样返回。 */
function migrateFibDrawing(drawing: DrawingObject): DrawingObject {
  if (!FIB_KINDS.has(drawing.kind) || !isLegacyFibParams(drawing.params)) return drawing
  const params = migrateDrawingParams(drawing.kind, drawing.params)
  const levels = readLevels(params)
  const labels = levels ? remapLevelLabels(drawing.labels, levels) : drawing.labels
  return {
    ...drawing,
    params,
    ...(labels === undefined ? {} : { labels }),
  }
}

/**
 * 迁移单个图元到 v7：补齐样式默认值，再处理 Fib 旧参数与标签。
 *
 * @param drawing 旧文档中的图元
 * @returns v7 形状的图元；未知 kind 原样保留
 */
function migrateDrawingV7(drawing: DrawingObject): DrawingObject {
  const type = findDrawingType(drawing.kind)
  if (!type) return drawing
  const style = resolveDrawingStyle(type.styleSpec(), drawing.style)
  // v8 还需要读取原始 fill 是否显式存在，以判断旧版默认透明度。
  if (drawing.style.fill === undefined) delete style.fill
  else style.fill = drawing.style.fill
  return migrateFibDrawing({ ...drawing, style })
}

/** v7 图元填充透明度并入颜色 alpha；不再保留第二份透明度字段。 */
function migrateFill(drawing: DrawingObject): DrawingObject {
  const style = { ...drawing.style } as DrawingStyle & Record<string, unknown>
  const opacity =
    typeof style.fillOpacity === 'number'
      ? style.fillOpacity
      : LEGACY_FILLED_KINDS.has(drawing.kind)
        ? 0.1
        : undefined
  if (typeof opacity === 'number') {
    const base = style.fill === 'inherit' || style.fill === undefined ? style.stroke : style.fill
    style.fill = multiplyAlpha(String(base ?? DEFAULT_DRAWING_STROKE), opacity)
  }
  delete style.fillOpacity
  return { ...drawing, style }
}

/** 脚本 LineStyle 的箭头值搬进正交的 `arrow` 字段。 */
function migrateArrow(drawing: DrawingObject): DrawingObject {
  const rawStyle: Record<string, unknown> = { ...drawing.style }
  const legacy = rawStyle.strokeStyle
  if (legacy !== 'arrow_left' && legacy !== 'arrow_right' && legacy !== 'arrow_both') {
    return drawing
  }
  const arrow = legacy === 'arrow_left' ? 'start' : legacy === 'arrow_right' ? 'end' : 'both'
  return { ...drawing, style: { ...drawing.style, strokeStyle: 'solid', arrow } }
}

/** 平行通道的延伸从 params 搬到图元顶层。 */
function migrateExtend(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'parallel-channel') return drawing
  const params = { ...drawing.params }
  const value = params.extend
  if (value === undefined) return drawing
  delete params.extend
  const extend =
    value === 'left' || value === 'right' || value === 'both' || value === 'none' ? value : 'none'
  return { ...drawing, params, extend }
}

/** 文本工具的 labels.inside 内容搬进 DrawingText。 */
function migrateText(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'label') return drawing
  const label = drawing.labels?.inside
  if (!label) return drawing
  const labels = { ...drawing.labels }
  delete labels.inside
  return {
    ...drawing,
    ...(drawing.text === undefined
      ? {
          text: {
            value: label.text,
            align:
              label.position === 'end'
                ? ('right' as const)
                : label.position === 'center'
                  ? ('center' as const)
                  : ('left' as const),
            verticalAlign: 'middle' as const,
          },
        }
      : {}),
    labels,
  }
}

/** 多空计划的主开关改名。 */
function migratePosition(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'position') return drawing
  const params = { ...drawing.params }
  if (params.showLabels === undefined) return drawing
  const showText = params.showText ?? params.showLabels
  delete params.showLabels
  return { ...drawing, params: { ...params, showText } }
}

/** 圆弧和曲线原本没有填充；用透明填充保持迁移前后外观一致。 */
function preserveOpenOutlineFill(drawing: DrawingObject): DrawingObject {
  if (drawing.kind !== 'arc' && drawing.kind !== 'curve') return drawing
  return {
    ...drawing,
    style: {
      ...drawing.style,
      fill: withAlpha(String(drawing.style.stroke ?? DEFAULT_DRAWING_STROKE), 0),
    },
  }
}

/**
 * 迁移单个图元到 v8：收口透明度、箭头、延伸、文本、开关与轮廓填充。
 *
 * @param drawing v7 形状图元
 * @returns v8 形状图元；未知 kind 原样保留
 */
function migrateDrawingV8(drawing: DrawingObject): DrawingObject {
  let current = migrateFill(drawing)
  current = migrateArrow(current)
  current = migrateExtend(current)
  current = migrateText(current)
  current = migratePosition(current)
  return preserveOpenOutlineFill(current)
}

/**
 * 把旧文档图元按来源版本迁移到 v8。
 *
 * @param drawings 旧文档的图元数组
 * @param fromVersion 旧文档版本：6 需要 v7+v8，7 只需 v8，8 原样返回
 * @returns v8 形状的图元数组；无需迁移时返回入参本身
 */
export function migrateLegacyLayoutDrawings(
  drawings: ReadonlyArray<DrawingObject>,
  fromVersion: number,
): ReadonlyArray<DrawingObject> {
  let current = drawings
  if (fromVersion < 7) current = current.map(migrateDrawingV7)
  if (fromVersion < 8) current = current.map(migrateDrawingV8)
  return current
}
