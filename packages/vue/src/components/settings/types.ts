// 通用设置窗口的页面与分组契约。
import type { Component } from 'vue'

export interface SettingsGroup<Page extends string> {
  readonly id: string
  readonly label: string
  readonly pages: readonly {
    readonly id: Page
    readonly label: string
    readonly icon: Component
  }[]
}
