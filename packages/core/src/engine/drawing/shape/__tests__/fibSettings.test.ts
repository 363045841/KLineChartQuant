/** Fib 参数面板：显示开关、左右对齐、背景、方向、延伸与预设。 */

import { describe, expect, it } from 'vitest'
import {
  createDrawingComputeContext,
  createLinearProjection,
  createResolvedDrawing,
} from '../../__tests__/helpers/drawingTestKit'
import { migrateDrawingParams } from '../../index'
import { drawingKindSettings } from '../../model/impl/drawingKindSpecs'
import { resolveShapeGeometry } from '../base'
import type { DrawingLevel } from '../levels'
import { requireDrawingType } from '../registry'
import type { ShapeGeometry } from '../types'

const anchors = [
  { id: 'a', type: 'point' as const, index: 0, price: 100 },
  { id: 'b', type: 'point' as const, index: 10, price: 60 },
]

/** 固定三条档位，隔离默认梯子对断言的干扰。 */
function fibParams(overrides: Readonly<Record<string, unknown>> = {}) {
  return {
    levels: [
      { ratio: 0, color: '#111111', enabled: true },
      { ratio: 0.5, color: '#222222', enabled: true },
      { ratio: 1, color: '#333333', enabled: true },
    ],
    showRatios: true,
    showPrices: true,
    background: true,
    labelSide: 'left',
    reverse: false,
    ...overrides,
  }
}

/** 用固定参数计算回撤几何；`logAxis` 声明当前轴是否为对数轴。 */
function compute(overrides: Readonly<Record<string, unknown>> = {}, logAxis = false): ShapeGeometry {
  const projection = logAxis
    ? createDrawingComputeContext(
        (anchor) => ({ x: anchor.index * 10, y: 200 - (anchor.price ?? 0) }),
        true,
      )
    : createLinearProjection()
  const geometry = resolveShapeGeometry(requireDrawingType('fib-retracement'),
    createResolvedDrawing('fib-retracement', anchors, fibParams(overrides)),
    projection,
  )
  if (!geometry) throw new Error('missing fib geometry')
  return geometry
}

describe('Fib 参数面板', () => {
  it('只显示比例或只显示价格', () => {
    expect(compute({ showPrices: false }).texts?.map((text) => text.value)).toEqual([
      '0',
      '0.5',
      '1',
    ])
    expect(compute({ showRatios: false }).texts?.map((text) => text.value)).toEqual([
      '60.00',
      '80.00',
      '100.00',
    ])
    expect(compute({ showRatios: false, showPrices: false }).texts).toHaveLength(0)
  })

  it('关闭背景后不产生档位填充', () => {
    expect(compute().areas).toHaveLength(2)
    expect(compute({ background: false }).areas).toHaveLength(0)
  })

  it('文字可以贴右端', () => {
    const text = compute({ labelSide: 'right' }).texts?.[0]
    expect(text).toMatchObject({ point: { x: 100 }, align: 'right' })
  })

  it('反转把 0 档换到第一个锚点', () => {
    // 0 档价格：默认在第二个锚点（60），反转后到第一个锚点（100）。
    expect(compute().texts?.[0]?.value).toBe('0 (60.00)')
    expect(compute({ reverse: true }).texts?.[0]?.value).toBe('0 (100.00)')
  })

  it('延伸把档位线扩到绘图区边缘，可见范围同步放开', () => {
    const drawing = {
      ...createResolvedDrawing('fib-retracement', anchors, fibParams()),
      extend: 'left' as const,
    }
    const extended = resolveShapeGeometry(requireDrawingType('fib-retracement'),
      drawing,
      createLinearProjection(),
    )
    expect(extended?.segments?.[0]?.a.x).toBe(0)
    expect(extended?.segments?.[0]?.b.x).toBe(100)
    expect(requireDrawingType('fib-retracement').extent(drawing).start).toBeNull()
  })

  it('对数价格选项默认关闭、按参数解析并进入设置 schema', () => {
    const type = requireDrawingType('fib-retracement')
    expect(type.params.defaults().logScale).toBe(false)
    expect(type.params.parse({}).logScale).toBe(false)
    expect(type.params.parse({ logScale: true }).logScale).toBe(true)
    expect(
      type.settings().fields.find((field) => field.path === 'params.logScale'),
    ).toMatchObject({ kind: 'boolean', group: '档位计算', requiresLogScale: true })
    // 旧文档没有该字段时按关闭解析。
    expect(migrateDrawingParams('fib-retracement', { levels: [0, 0.5] }).logScale).toBe(false)
  })

  it('默认按价格差计算档位', () => {
    expect(compute().texts?.map((text) => text.value)).toEqual([
      '0 (60.00)',
      '0.5 (80.00)',
      '1 (100.00)',
    ])
  })

  it('勾选基于对数价格后按等比插值', () => {
    // 0 档在第二个锚点（60），0.5 档 = 60 × (100 / 60)^0.5。
    expect(compute({ logScale: true }, true).texts?.map((text) => text.value)).toEqual([
      '0 (60.00)',
      '0.5 (77.46)',
      '1 (100.00)',
    ])
  })

  it('勾选基于对数价格但轴不是对数时，按价格差计算', () => {
    expect(compute({ logScale: true }).texts?.map((text) => text.value)).toEqual([
      '0 (60.00)',
      '0.5 (80.00)',
      '1 (100.00)',
    ])
  })

  it('回撤预设一次写入档位与方向', () => {
    const presets = drawingKindSettings('fib-retracement').presets ?? []
    expect(presets.map((preset) => preset.label)).toEqual(['经典', '扩展', 'OTE'])
    const extension = presets.find((preset) => preset.id === 'extension')
    expect(extension?.patch['params.reverse']).toBe(true)
    const levels = extension?.patch['params.levels'] as readonly DrawingLevel[]
    expect(levels.filter((level) => level.enabled).map((level) => level.ratio)).toEqual([
      0, 1, 1.272, 1.414, 1.618, 2, 2.618, 3.618, 4.236,
    ])
  })
})
