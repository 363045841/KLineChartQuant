/** 形状注册表不变量：拖拽放置只能声明两个输入锚点。 */

import { describe, expect, it } from 'vitest'
import { pointAnchorSpec } from '../base.js'
import { MagnifierType } from '../magnifier.js'
import { DrawingTypeRegistry } from '../registry.js'
import type { AnchorSpec } from '../types.js'

describe('DrawingTypeRegistry', () => {
  it('拒绝输入锚点数不为 2 的拖拽放置形状', () => {
    class ThreeAnchorMagnifier extends MagnifierType {
      override anchorSpec(): AnchorSpec {
        return pointAnchorSpec(3)
      }
    }
    const registry = new DrawingTypeRegistry()
    expect(() => registry.register(new ThreeAnchorMagnifier())).toThrow(TypeError)
  })
})
