/** 江恩与形态形状：档位、填充、比例、颈线与命中区域。 */

import { drawingAnchorPrice } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { createDrawingComputeContext } from '../../__tests__/helpers/drawingTestKit'
import { requireDrawingType } from '../../shape/registry'
import { resolveShapeGeometry } from '../base'
import type { DrawingProjection } from '../../shape/types'
import type { ResolvedDrawingAnchor, ResolvedDrawingObject } from '../../types'

/** 统一投影：索引 i → x = i*10，价格 p → y = 200 - p。 */
const projection = (): DrawingProjection =>
  createDrawingComputeContext((anchor) => ({
    x: anchor.index * 10,
    y: 200 - drawingAnchorPrice(anchor),
  }))

/** 五点形态锚点：X/A/B/C/D 依次起伏。 */
const FIVE_POINTS: ResolvedDrawingAnchor[] = [
  { id: 'x', type: 'point', index: 0, price: 50 },
  { id: 'a', type: 'point', index: 1, price: 70 },
  { id: 'b', type: 'point', index: 2, price: 60 },
  { id: 'c', type: 'point', index: 3, price: 80 },
  { id: 'd', type: 'point', index: 4, price: 55 },
]

/** 构造指定种类与锚点的已解析图元。 */
function drawing(
  kind: ResolvedDrawingObject['kind'],
  anchors: ResolvedDrawingAnchor[],
): ResolvedDrawingObject {
  return {
    id: 'shape',
    kind,
    paneId: 'main',
    visible: true,
    anchors,
    params: {},
    style: { stroke: '#2962ff' },
  }
}

describe('gann shapes', () => {
  const twoPoints: ResolvedDrawingAnchor[] = [
    { id: 'a', type: 'point', index: 0, price: 40 },
    { id: 'b', type: 'point', index: 10, price: 60 },
  ]

  it('江恩箱输出双向网格、两条对角线与价格读数', () => {
    const geometry = resolveShapeGeometry(requireDrawingType('gann-box'),
      drawing('gann-box', twoPoints),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(7 * 2 + 2)
    expect(geometry?.texts).toHaveLength(7)
    // 网格空隙不是隐形命中区：鼠标按在其中直接穿透。
    expect(geometry?.areas).toBeUndefined()
  })

  it('江恩扇每个启用档位一条向右延伸的射线', () => {
    const geometry = resolveShapeGeometry(requireDrawingType('gann-fan'),
      drawing('gann-fan', twoPoints),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(9)
    expect(geometry?.segments?.every((segment) => segment.extend === 'right')).toBe(true)
    expect(geometry?.texts?.map((text) => text.value)).toEqual([
      '1/8',
      '1/4',
      '1/3',
      '1/2',
      '1/1',
      '2/1',
      '3/1',
      '4/1',
      '8/1',
    ])
  })

  it('江恩方在网格与角度扇之外输出同心四分之一椭圆', () => {
    const geometry = resolveShapeGeometry(requireDrawingType('gann-square'),
      drawing('gann-square', twoPoints),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(7 * 2 + 5)
    expect(geometry?.outlines).toHaveLength(4)
    expect(geometry?.outlines?.every((outline) => outline.points.length > 2)).toBe(true)
  })

  it('禁用的档位不再产生几何', () => {
    const params = {
      levels: [
        { ratio: 0.5, color: '#ef5350', enabled: false, label: '0.5' },
      ],
    }
    const geometry = resolveShapeGeometry(requireDrawingType('gann-box'),
      { ...drawing('gann-box', twoPoints), params },
      projection(),
    )
    // 只有两条对角线。
    expect(geometry?.segments).toHaveLength(2)
    expect(geometry?.texts).toEqual([])
  })
})

describe('pattern shapes', () => {
  it('XABCD 绘制折线、两块填充、顶点标签与腿比例', () => {
    const geometry = resolveShapeGeometry(requireDrawingType('xabcd'),
      drawing('xabcd', FIVE_POINTS),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(4)
    expect(geometry?.areas).toHaveLength(2)
    expect(geometry?.texts?.map((text) => text.value)).toEqual([
      'X',
      'A',
      'B',
      'C',
      'D',
      '0.500',
      '2.000',
      '1.250',
    ])
  })

  it.each([
    {
      kind: 'elliott-impulse' as const,
      points: [{ id: '0', type: 'point' as const, index: -1, price: 40 }, ...FIVE_POINTS],
      segments: 5,
      labels: ['0', '1', '2', '3', '4', '5'],
    },
    {
      kind: 'elliott-correction' as const,
      points: FIVE_POINTS.slice(0, 4),
      segments: 3,
      labels: ['0', 'A', 'B', 'C'],
    },
  ])('$kind 输出 $segments 条折线与起点 0 顶点标签', ({ kind, points, segments, labels }) => {
    const geometry = resolveShapeGeometry(
      requireDrawingType(kind),
      drawing(kind, points),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(segments)
    expect(geometry?.texts?.map((text) => text.value)).toEqual(labels)
    expect(geometry?.areas).toBeUndefined()
  })

  it('头肩在首尾腿之间输出虚线颈线', () => {
    const anchors: ResolvedDrawingAnchor[] = [
      { id: 's', type: 'point', index: 0, price: 40 },
      { id: 'ls', type: 'point', index: 1, price: 60 },
      { id: 't1', type: 'point', index: 2, price: 50 },
      { id: 'h', type: 'point', index: 3, price: 70 },
      { id: 't2', type: 'point', index: 4, price: 50 },
      { id: 'rs', type: 'point', index: 5, price: 60 },
      { id: 'e', type: 'point', index: 6, price: 40 },
    ]
    const geometry = resolveShapeGeometry(requireDrawingType('head-shoulders'),
      drawing('head-shoulders', anchors),
      projection(),
    )
    expect(geometry?.segments).toHaveLength(7)
    expect(geometry?.segments?.some((segment) => segment.dashed)).toBe(true)
    expect(geometry?.texts?.map((text) => text.value)).toEqual(['LS', 'H', 'RS'])
  })

  it('谐波形态在完成点输出名称与校验结果', () => {
    const geometry = resolveShapeGeometry(requireDrawingType('gartley'),
      drawing('gartley', FIVE_POINTS),
      projection(),
    )
    const badge = geometry?.texts?.find((text) => text.value.startsWith('Gartley'))
    expect(badge?.value).toMatch(/^Gartley [✓✗]$/)
  })
})
