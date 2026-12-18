/** 验证绘图引导色 token：取值稳定，且不占用既有调色板。 */
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_DRAWING_STROKE,
  DRAWING_GUIDE_COLOR,
  DRAWING_LEVEL_PALETTE,
  DRAWING_VALIDATION_COLORS,
} from '../index.js'

describe('DRAWING_GUIDE_COLOR', () => {
  it('取值为 TV 参考的中性引导灰', () => {
    expect(DRAWING_GUIDE_COLOR).toBe('#787b86')
  })

  it('不占用档位调色板，也不与缺省描边或校验色重复', () => {
    expect(DRAWING_LEVEL_PALETTE).not.toContain(DRAWING_GUIDE_COLOR)
    expect(DRAWING_GUIDE_COLOR).not.toBe(DEFAULT_DRAWING_STROKE)
    expect(Object.values(DRAWING_VALIDATION_COLORS)).not.toContain(DRAWING_GUIDE_COLOR)
  })
})
