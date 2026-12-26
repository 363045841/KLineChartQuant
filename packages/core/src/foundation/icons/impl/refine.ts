/**
 * 图标规格光学精修：在注册阶段自动补全几何中心锚点、双色调层次与错峰编排序号。
 *
 * - 几何锚点锁定：所有圆与矩形自动注入精确 `(ox, oy)` 中心坐标，彻底消除偏心部件缩放漂移；
 * - 双色调和谐：主结构映射至 `accent`，辅助点缀色映射至伴随高光 `sub`，涨/跌/危险保持金融原色；
 * - 错峰叙事：未显式指定 `stagger` 的控制锚点与特征点自动递增编排序号，形成连贯进场节奏。
 */
import type {
  KlcAccentTone,
  KlcIconLeafNode,
  KlcIconNode,
  KlcIconSpec,
  KlcSemanticTone,
} from '../types.js'

const FINANCE_TONES: ReadonlySet<KlcSemanticTone> = new Set(['up', 'down', 'danger'])

const ACCENT_OVERRIDES: Readonly<Record<string, KlcAccentTone>> = {
  'fib-retracement': 'gold',
  'fib-extension': 'gold',
  'fib-extension-trend': 'gold',
  'flat-line': 'gold',
  label: 'gold',
  'gann-box': 'violet',
  'gann-fan': 'violet',
  'gann-square': 'violet',
  position: 'up',
  'short-position': 'down',
  'profile-vrvp': 'gold',
  'profile-svp': 'gold',
  'profile-tpo': 'gold',
  footprint: 'gold',
  replay: 'cyan',
  sparkles: 'violet',
  bell: 'gold',
  'bell-plus': 'gold',
  'magnet-filled': 'cyan',
  'calendar-search': 'blue',
  star: 'gold',
  'star-filled': 'gold',
  sun: 'gold',
  flame: 'gold',
  bolt: 'gold',
  moon: 'violet',
  brain: 'violet',
  command: 'violet',
  'command-24': 'violet',
  palette: 'violet',
  gauge: 'cyan',
}

function inferAccent(nodes: readonly KlcIconNode[], baseStroke: number): KlcAccentTone {
  const score = new Map<KlcAccentTone, number>()
  const visit = (leaf: KlcIconLeafNode): void => {
    const isSmallDot = leaf.tag === 'circle' && leaf.r <= 2.2
    const strokeWeight = leaf.w === 0 ? 0 : (leaf.w ?? baseStroke) * (leaf.op ?? 1)
    const entries: Array<[KlcSemanticTone | undefined, number]> = [
      [leaf.strokeTone, strokeWeight * (isSmallDot ? 0.35 : 1)],
      [leaf.fillTone, isSmallDot ? 0.2 : 0.5],
    ]
    for (const [tone, weight] of entries) {
      if (!tone || tone === 'accent' || tone === 'sub' || FINANCE_TONES.has(tone)) continue
      score.set(tone, (score.get(tone) ?? 0) + weight)
    }
  }
  for (const node of nodes) {
    if (node.tag === 'g') node.children.forEach(visit)
    else visit(node)
  }
  let best: KlcAccentTone = 'blue'
  let bestScore = 0
  for (const [tone, value] of score) {
    if (value > bestScore) {
      best = tone
      bestScore = value
    }
  }
  return best
}

function mapSemanticTone(
  tone: KlcSemanticTone | undefined,
  accent: KlcAccentTone,
): KlcSemanticTone | undefined {
  if (!tone) return undefined
  if (tone === 'accent' || tone === 'sub' || FINANCE_TONES.has(tone)) return tone
  return tone === accent ? 'accent' : 'sub'
}

interface Cursor {
  node: number
}

function refineLeaf(leaf: KlcIconLeafNode, accent: KlcAccentTone, cursor: Cursor): KlcIconLeafNode {
  const strokeTone = mapSemanticTone(leaf.strokeTone, accent)
  const fillTone = mapSemanticTone(leaf.fillTone, accent)

  let ox = leaf.ox
  let oy = leaf.oy
  if (leaf.tag === 'circle') {
    ox ??= leaf.cx
    oy ??= leaf.cy
  } else if (leaf.tag === 'rect') {
    ox ??= Math.round((leaf.x + leaf.width / 2) * 100) / 100
    oy ??= Math.round((leaf.y + leaf.height / 2) * 100) / 100
  }

  let fx = leaf.fx
  let stagger = leaf.stagger
  if (leaf.tag === 'circle' && !fx) {
    if (leaf.fillSolid) {
      fx = 'dot'
      stagger ??= cursor.node++
    } else if (!leaf.wash && leaf.r <= 2.2) {
      fx = 'node'
      stagger ??= cursor.node++
    }
  } else if ((fx === 'node' || fx === 'dot') && stagger === undefined) {
    stagger = cursor.node++
  }

  return {
    ...leaf,
    ...(strokeTone ? { strokeTone } : {}),
    ...(fillTone ? { fillTone } : {}),
    ...(ox !== undefined ? { ox } : {}),
    ...(oy !== undefined ? { oy } : {}),
    ...(fx ? { fx } : {}),
    ...(stagger !== undefined ? { stagger } : {}),
  }
}

/** 精修整枚图标规格（纯函数，结果可安全缓存）。 */
export function refineKlcIconSpec(spec: KlcIconSpec): KlcIconSpec {
  const baseStroke = spec.grid === 24 ? 1.5 : spec.grid === 18 ? 1.35 : 1.25
  const accent = spec.accent ?? ACCENT_OVERRIDES[spec.id] ?? inferAccent(spec.nodes, baseStroke)
  const cursor: Cursor = { node: 0 }
  const nodes: KlcIconNode[] = spec.nodes.map((node) => {
    if (node.tag === 'g') {
      return {
        ...node,
        children: node.children.map((child) => refineLeaf(child, accent, cursor)),
      }
    }
    return refineLeaf(node, accent, cursor)
  })
  return { ...spec, accent, nodes }
}
