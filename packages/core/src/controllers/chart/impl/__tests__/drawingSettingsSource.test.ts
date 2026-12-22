/** 图元设置纯派生逻辑：轴可用性与刷新签名的 Node 单元测试，不依赖 DOM。 */
import { describe, expect, it } from 'vitest'
import type { DrawingObject } from '@/engine/drawing/index.js'
import type { AxisConfigMap, AxisScaleConfig } from '@/engine/pane/axisTypes.js'
import type { PriceRange } from '@/engine/scale/index.js'
import { ScaleType } from '@/foundation/types/scaleType'
import {
  buildDrawingSettingsKey,
  drawingUsesEffectiveLogAxis,
  drawingsUseLogAxis,
  type ResolveDrawingAxis,
} from '../drawingSettingsSource.js'

const POSITIVE_RANGE: PriceRange = { minPrice: 10, maxPrice: 100 }

/** 构造最小图元对象；只为轴可用性派生提供身份、Pane 与归属。 */
function drawing(id: string, ownerId?: string): DrawingObject {
  return {
    id,
    kind: 'fib-retracement',
    paneId: 'main',
    ...(ownerId === undefined ? {} : { ownerId }),
    visible: true,
    anchors: [],
    params: {},
    style: { stroke: '#2962ff' },
  } satisfies DrawingObject
}

/** 构造一条完整的轴配置。 */
function axisConfig(scale: AxisScaleConfig) {
  return { side: 'right' as const, scale, range: { mode: 'all' as const } }
}

const LINEAR_CONFIG = axisConfig({ type: ScaleType.Linear })
const LOG_CONFIG = axisConfig({ type: ScaleType.Log })
const LINEAR_CONFIGS: AxisConfigMap = { main: LINEAR_CONFIG }
const LOG_CONFIGS: AxisConfigMap = { main: LOG_CONFIG }
const MIXED_CONFIGS: AxisConfigMap = { main: LOG_CONFIG, indicator: LINEAR_CONFIG }

/** 按图元 id 提供固定轴事实的解析器。 */
function resolver(
  entries: Readonly<Record<string, { readonly axisId: string; readonly range: PriceRange }>>,
): ResolveDrawingAxis {
  return (target) => {
    const entry = entries[target.id]
    if (!entry) throw new Error(`缺少测试轴事实：${target.id}`)
    return entry
  }
}

describe('图元设置纯派生逻辑', () => {
  it.each([
    ['线性轴且正价格', LINEAR_CONFIGS, POSITIVE_RANGE, false],
    ['对数轴且正价格', LOG_CONFIGS, POSITIVE_RANGE, true],
    ['对数轴范围含 0', LOG_CONFIGS, { minPrice: 0, maxPrice: 100 }, false],
    ['对数轴范围含负数', LOG_CONFIGS, { minPrice: -10, maxPrice: 100 }, false],
  ] as const)('单图元：%s', (_, axisConfigs, range, expected) => {
    const resolveAxis = resolver({ fib: { axisId: 'main', range } })
    expect(drawingUsesEffectiveLogAxis(drawing('fib'), axisConfigs, resolveAxis)).toBe(expected)
  })

  it('缺少轴配置时抛出非法状态', () => {
    const resolveAxis = resolver({ fib: { axisId: 'main', range: POSITIVE_RANGE } })
    expect(() => drawingUsesEffectiveLogAxis(drawing('fib'), {}, resolveAxis)).toThrow(
      '轴 main 缺少完整配置',
    )
  })

  const multiDrawings = new Map([
    ['a', drawing('a')],
    ['b', drawing('b')],
    ['linear', drawing('linear', 'indicator')],
  ])
  const multiResolver = resolver({
    a: { axisId: 'main', range: POSITIVE_RANGE },
    b: { axisId: 'main', range: POSITIVE_RANGE },
    linear: { axisId: 'indicator', range: POSITIVE_RANGE },
  })

  it.each([
    [[], false],
    [['a'], true],
    [['a', 'b'], true],
    [['a', 'linear'], false],
    [['missing'], false],
  ] as const)('多选：%j', (ids, expected) => {
    expect(drawingsUseLogAxis(ids, multiDrawings, MIXED_CONFIGS, multiResolver)).toBe(expected)
  })

  it('刷新签名只随影响设置声明的事实变化', () => {
    const first = drawing('a')
    const second = drawing('b')
    const input = {
      drawings: [first, second],
      axisConfigs: LOG_CONFIGS,
      symbolKey: 'CN:600519',
      period: 'D',
      resolveAxis: resolver({
        a: { axisId: 'main', range: POSITIVE_RANGE },
        b: { axisId: 'main', range: POSITIVE_RANGE },
      }),
    }
    const base = buildDrawingSettingsKey(input)
    const zeroRangeResolver = resolver({
      a: { axisId: 'main', range: { minPrice: 0, maxPrice: 100 } },
      b: { axisId: 'main', range: POSITIVE_RANGE },
    })

    expect(buildDrawingSettingsKey({ ...input, drawings: [second, first] })).toBe(base)
    expect(
      buildDrawingSettingsKey({
        ...input,
        drawings: [{ ...first, params: { logScale: true } }, second],
      }),
    ).toBe(base)
    expect(buildDrawingSettingsKey({ ...input, axisConfigs: LINEAR_CONFIGS })).not.toBe(base)
    expect(buildDrawingSettingsKey({ ...input, resolveAxis: zeroRangeResolver })).not.toBe(base)
    expect(buildDrawingSettingsKey({ ...input, period: 'W' })).not.toBe(base)
    expect(buildDrawingSettingsKey({ ...input, symbolKey: 'CN:000001' })).not.toBe(base)
  })
})
