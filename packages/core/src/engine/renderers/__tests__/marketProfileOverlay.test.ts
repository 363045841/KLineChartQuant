/**
 * 市场轮廓覆盖层契约测试：验证 overlay 层带归属、按设置模式绘制原语、
 * 筹码条裁剪与 TPO/价值区/POC 文本产出。
 */
import { describe, expect, it } from 'vitest'
import {
  createKLineData,
  createMockBoundRenderContext,
} from '@/engine/__tests__/helpers/renderTestKit'
import type { BoundRenderContext } from '@/foundation/plugin/index'
import { resolveThemeColors } from '@/foundation/tokens/index'
import { ChartDataViewId } from '@/foundation/types/chartView'
import type { PaintPrimitive } from '@/rendering/primitives/types'
import type { PrimitiveDrawContext } from '@/rendering/scene/types'
import { createMarketProfileOverlayLayer } from '../marketProfileOverlay'

const PANE_HEIGHT = 400
const PRICE_AXIS = { priceToY: (price: number) => 400 - (price - 95) * 3 }

/** 以原语捕获器包装绑定上下文，避免测试只验证支路实现而不验证提交内容。 */
function paintModel(
  mode: 'off' | 'vrvp' | 'svp' | 'tpo',
  overrides: Parameters<typeof createMockBoundRenderContext>[0] = {},
): readonly PaintPrimitive[] {
  const base = createMockBoundRenderContext({
    data: createKLineData(60),
    range: { start: 0, end: 60 },
    paneWidth: 800,
    pane: { height: PANE_HEIGHT, yAxis: PRICE_AXIS },
    settings: { volumeProfileMode: mode },
    ...overrides,
  })
  const captured: PaintPrimitive[] = []
  const context: PrimitiveDrawContext<BoundRenderContext> = {
    ...base,
    primitives: (primitives) => {
      captured.push(...primitives)
    },
  }
  createMarketProfileOverlayLayer('main').paint(context)
  return captured
}

describe('marketProfileOverlay', () => {
  it('注册在 overlay 层带并随设置模式开关产出空结果', () => {
    const layer = createMarketProfileOverlayLayer('main')
    expect(layer.kind).toBe('draw-list')
    expect(layer.role).toBe('overlay')
    expect(layer.pane).toBe('main')
    expect(paintModel('off')).toHaveLength(0)
  })

  it('VRVP 绘制裁剪后的筹码条、价值区与 POC 控制线及价签', () => {
    const commands = paintModel('vrvp')
    const colors = resolveThemeColors('light').volumeProfile
    const texts = commands.filter(
      (item): item is Extract<PaintPrimitive, { kind: 'text' }> => item.kind === 'text',
    )
    const vahLabel = texts.find((item) => item.text.startsWith('VAH '))
    const valLabel = texts.find((item) => item.text.startsWith('VAL '))
    const pocLabel = texts.find((item) => item.text.startsWith('VRVP POC '))
    expect(vahLabel).toBeDefined()
    expect(valLabel).toBeDefined()
    expect(pocLabel).toBeDefined()
    expect(pocLabel?.color).toBe(resolveThemeColors('light').foreground)
    expect(pocLabel?.x).toBe(vahLabel?.x)
    expect(pocLabel?.x).toBe(valLabel?.x)

    const rects = commands.filter(
      (item): item is Extract<PaintPrimitive, { kind: 'rect' }> => item.kind === 'rect',
    )
    for (const rect of rects) {
      expect(rect.y).toBeGreaterThanOrEqual(0)
      expect(rect.y + rect.height).toBeLessThanOrEqual(PANE_HEIGHT + 1e-6)
    }
    expect(
      rects.some(
        (item) => item.color === colors.valueAreaUp || item.color === colors.valueAreaDown,
      ),
    ).toBe(true)

    const pocs = commands.filter(
      (item): item is Extract<PaintPrimitive, { kind: 'stroke' }> =>
        item.kind === 'stroke' && item.color === colors.pointOfControl,
    )
    expect(pocs).toHaveLength(1)
    expect(pocs[0]?.width).toBe(1.5)
  })

  it('TPO 模式输出字母矩阵文本且不绘制筹码条', () => {
    const commands = paintModel('tpo')
    const colors = resolveThemeColors('light').volumeProfile
    const textItems = commands.filter(
      (item): item is Extract<PaintPrimitive, { kind: 'text' }> => item.kind === 'text',
    )
    const texts = textItems.map((item) => item.text)
    expect(texts.some((text) => /^[A-Za-z]+$/.test(text))).toBe(true)
    const tpoPoc = textItems.find((item) => item.text.startsWith('TPO POC '))
    expect(tpoPoc).toBeDefined()
    expect(tpoPoc?.x).toBe(textItems.find((item) => item.text.startsWith('VAH '))?.x)
    expect(
      commands.some((item) => item.kind === 'rect' && item.color === colors.valueAreaBand),
    ).toBe(true)
    expect(
      commands.some((item) => item.kind === 'rect' && item.color === colors.boxBackground),
    ).toBe(false)
    expect(
      commands.some(
        (item) =>
          item.kind === 'rect' &&
          (item.color === colors.valueAreaUp || item.color === colors.valueAreaDown),
      ),
    ).toBe(false)
  })

  it('SVP 可独立产出快照，分时视图不绘制', () => {
    expect(paintModel('svp').length).toBeGreaterThan(0)
    expect(paintModel('vrvp', { dataView: ChartDataViewId.TimeShare })).toHaveLength(0)
  })
})
