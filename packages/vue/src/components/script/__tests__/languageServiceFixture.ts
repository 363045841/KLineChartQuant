/** 语言服务替身：vi.mock 工厂与用例断言共享同一实例。 */
import type { Extension } from '@codemirror/state'
import { vi } from 'vitest'

export const language = {
  create: vi.fn(),
  initialize: vi.fn<(source: () => string) => Promise<Extension>>(),
  dispose: vi.fn(),
  formatDocument: vi.fn(),
}
