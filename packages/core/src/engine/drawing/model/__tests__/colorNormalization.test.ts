/** 绘图颜色边界：输入进入文档时规范成 hex/token，渲染投影统一解析成最终主题色。 */
import { describe, expect, it } from 'vitest'
import { createScriptColorResolver, lightTheme } from '@/foundation/tokens/index.js'
import { createDrawingObject, createLinearProjection, createResolvedDrawing } from '../../__tests__/helpers/drawingTestKit.js'
import { resolveDrawingColors } from '../../geometry/impl/resolveDrawingColors.js'
import { resolveShapeGeometry } from '../../shape/base.js'
import { requireDrawingType } from '../../shape/registry.js'
import { normalizeCurrentDrawing } from '../impl/drawingNormalization.js'

describe('drawing color normalization boundary', () => {
  it('把样式与 levelList 中的浏览器颜色规范成 hex', () => {
    const raw = createDrawingObject({
      id: 'fib',
      kind: 'fib-retracement',
      params: {
        background: true,
        levels: [
          { ratio: 0, color: 'rgb(0, 0, 0)', enabled: true },
          { ratio: 1, color: 'hsl(0, 100%, 50%)', enabled: true },
        ],
      },
      style: { stroke: 'rgba(41, 98, 255, 0.5)', fill: 'transparent', textColor: 'red' },
    })
    const normalized = normalizeCurrentDrawing(raw)
    expect(normalized.style).toMatchObject({
      stroke: '#2962ff80',
      fill: '#00000000',
      textColor: '#ff0000',
    })
    expect(normalized.params.levels).toEqual([
      { ratio: 0, color: '#000000', enabled: true },
      { ratio: 1, color: '#ff0000', enabled: true },
    ])
  })

  it('投影时把样式、顶层参数与档位 Token 全部解析成当前主题色', () => {
    const resolved = resolveDrawingColors(
      'fib-retracement',
      { stroke: '@token:foreground', fill: 'rgb(0, 0, 0)' },
      {
        levels: [{ ratio: 0, color: '@token:candleUpBody', enabled: true }],
      },
      createScriptColorResolver(lightTheme.colors),
    )
    expect(resolved.style).toMatchObject({
      stroke: lightTheme.colors.foreground,
      fill: '#000000',
    })
    expect(resolved.params.levels).toEqual([
      { ratio: 0, color: lightTheme.colors.candleUpBody, enabled: true },
    ])
  })

  it.each(['fib-retracement', 'fib-extension', 'fib-extension-trend'] as const)(
    '%s 的 rgb 档位颜色在边界规范化后正常生成背景填充',
    (kind) => {
      const type = requireDrawingType(kind)
      const defaults = type.params.defaults()
      const levels = Array.isArray(defaults.levels) ? defaults.levels : []
      const normalized = normalizeCurrentDrawing(
        createDrawingObject({
          id: 'fib',
          kind,
          params: {
            ...defaults,
            background: true,
            levels: levels.map((level) => ({
              ...(level as Record<string, unknown>),
              color: 'rgb(0, 0, 0)',
            })),
          },
        }),
      )
      const geometry = resolveShapeGeometry(
        type,
        createResolvedDrawing(
          kind,
          [
            { id: 'a', type: 'point', index: 0, price: 100 },
            { id: 'b', type: 'point', index: 10, price: 200 },
            { id: 'c', type: 'point', index: 10, price: 300 },
          ],
          normalized.params,
        ),
        createLinearProjection(),
      )
      expect(geometry?.areas?.every((area) => area.style?.fill === '#0000000f')).toBe(true)
    },
  )
})
