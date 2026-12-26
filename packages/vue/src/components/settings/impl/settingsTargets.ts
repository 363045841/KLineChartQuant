/** 设置项目标注册与跳转高亮的共享契约；高亮直接作用在目标元素自身布局上。 */
import type { InjectionKey } from 'vue'

/** 跳转高亮 class；由全局设置样式定义，目标元素与跳转控制器统一消费。 */
export const SETTINGS_JUMP_HIGHLIGHT_CLASS = 'settings-jump-highlight'

/** 设置窗口与设置项组件之间的目标登记接口。 */
export interface SettingsTargetHost {
  /** 登记设置项 DOM 节点，返回注销函数；重复登记时以最新节点为准。 */
  register(itemId: string, element: HTMLElement): () => void
  /** 节点已存在则立即回调，否则等待该设置项渲染登记完成。 */
  whenAvailable(itemId: string, callback: (element: HTMLElement) => void): () => void
}

export const SETTINGS_TARGET_HOST: InjectionKey<SettingsTargetHost> = Symbol('settings-target-host')
