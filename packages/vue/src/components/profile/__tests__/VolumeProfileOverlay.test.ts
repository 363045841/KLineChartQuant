/**
 * VolumeProfileOverlay 组件测试：验证模式切换时注册/卸载主图 overlay 图层及关闭态清空。
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import VolumeProfileOverlay, {
  type VolumeProfileOverlayController,
} from '../VolumeProfileOverlay.vue'

describe('VolumeProfileOverlay', () => {
  it('开启 VRVP 时注册渲染层并请求重绘，切回 off 时移除渲染层', async () => {
    const useRenderer = vi.fn()
    const removeRenderer = vi.fn()
    const requestRender = vi.fn()
    const controller: VolumeProfileOverlayController = {
      useRenderer,
      removeRenderer,
      requestRender,
    }

    const wrapper = mount(VolumeProfileOverlay, {
      props: {
        controller,
        mode: 'vrvp',
      },
    })

    expect(useRenderer).toHaveBeenCalledTimes(1)
    expect(requestRender).toHaveBeenCalledTimes(1)

    await wrapper.setProps({ mode: 'off' })
    await nextTick()
    expect(removeRenderer).toHaveBeenCalledWith('market-profile-vrvp-overlay')
    wrapper.unmount()
  })
})
