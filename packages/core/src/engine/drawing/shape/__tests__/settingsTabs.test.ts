/** 图元设置页签归属：文字内容、文字排版与文字外观只能出现在文本页。 */
import { describe, expect, it } from 'vitest'
import { settingTabs } from '@/foundation/settings/index.js'
import { BUILTIN_DRAWING_TYPES } from '../registry'
import { DRAWING_SETTING_TAB } from '../settings'
import { DRAWING_TEXT_STYLE_GROUP } from '../style'

/** 输入文字的控件类型；与样式分组共同覆盖全部文字设置。 */
const TEXT_FIELD_KINDS = new Set(['text', 'textarea', 'labels'])

describe('drawing settings tabs', () => {
  it('参数页排在样式页之前，设置弹窗默认落在参数页', () => {
    for (const type of BUILTIN_DRAWING_TYPES) {
      const fields = type.settings().fields
      const hasParams = fields.some((field) => field.tab === DRAWING_SETTING_TAB.params)
      if (!hasParams) continue
      expect(settingTabs(fields)[0]?.id, type.kind).toBe(DRAWING_SETTING_TAB.params)
    }
  })

  it('文字内容与文字外观全部归入文本页', () => {
    for (const type of BUILTIN_DRAWING_TYPES) {
      for (const field of type.settings().fields) {
        const isTextStyle = field.group === DRAWING_TEXT_STYLE_GROUP
        if (!isTextStyle && !TEXT_FIELD_KINDS.has(field.kind)) continue
        expect(field.tab, `${type.kind}:${field.path}`).toBe(DRAWING_SETTING_TAB.text)
      }
    }
  })

  it.each([
    'pitchfork',
    'schiff-pitchfork',
    'modified-schiff-pitchfork',
    'inside-pitchfork',
    'fair-value-gap',
    'order-block',
    'liquidity',
    'arrow-mark-up',
    'arrow-mark-down',
    'dedekind',
    'anchored-vwap',
    'fib-spiral',
    'fib-circles',
    'fib-arcs',
    'fib-wedge',
    'fixed-range-vp',
    'magnifier',
  ] as const)('%s 不涉及文字，不出现文本页', (kind) => {
    const fields = BUILTIN_DRAWING_TYPES.find((type) => type.kind === kind)!.settings().fields
    expect(
      fields.some((field) => field.tab === DRAWING_SETTING_TAB.text),
      kind,
    ).toBe(false)
    expect(
      fields.some((field) => field.group === DRAWING_TEXT_STYLE_GROUP),
      kind,
    ).toBe(false)
  })

  it.each([
    ['flag-mark', ['params.glyph', 'params.size']],
    ['icon-stamp', ['params.glyph', 'params.size']],
    ['fib-retracement', ['params.showRatios', 'params.showPrices', 'params.labelSide']],
    ['fib-extension', ['params.showRatios', 'params.showPrices', 'params.labelSide']],
    ['fib-extension-trend', ['params.showRatios', 'params.showPrices', 'params.labelSide']],
    ['fib-fan', ['params.showRatios']],
    ['fib-time-zones', ['params.showRatios']],
    ['fib-channel', ['params.showRatios']],
    ['fib-speed-fan', ['params.showRatios']],
    ['trend-fib-time', ['params.showRatios']],
    ['sonic', ['params.showRatios']],
    ['supersonic', ['params.showRatios']],
    ['golden-sonic', ['params.showRatios']],
    ['golden-supersonic', ['params.showRatios']],
    ['date-price-range', ['params.showPrice', 'params.showDate']],
    [
      'position',
      [
        'params.showText',
        'params.showHeader',
        'params.showLossSize',
        'params.showTargetLabel',
        'params.showStopLabel',
        'params.showPrices',
      ],
    ],
  ] as const)('%s 的文字显示参数在文本页', (kind, paths) => {
    const fields = BUILTIN_DRAWING_TYPES.find((type) => type.kind === kind)!.settings().fields
    for (const path of paths) {
      expect(fields.find((field) => field.path === path)?.tab, `${kind}:${path}`).toBe(
        DRAWING_SETTING_TAB.text,
      )
    }
  })
})
