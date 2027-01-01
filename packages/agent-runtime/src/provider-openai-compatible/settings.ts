// OpenAI-compatible Provider 的内存运行时设置存储，供测试与非持久化宿主使用。

import type { ProviderRuntimeSettings, ProviderRuntimeSettingsStore } from './types.js'

/** 用于测试或非持久化宿主的运行时设置与凭据内存存储。 */
export class InMemoryProviderRuntimeSettingsStore implements ProviderRuntimeSettingsStore {
  private value: ProviderRuntimeSettings | undefined

  /**
   * 读取当前内存中的运行时设置与凭据。
   * @param signal 用于在读取前取消操作的信号。
   * @returns 设置与凭据的副本；未写入时返回 undefined。
   */
  async read(signal?: AbortSignal): Promise<ProviderRuntimeSettings | undefined> {
    signal?.throwIfAborted()
    return this.value ? structuredClone(this.value) : undefined
  }

  /**
   * 原子保存运行时设置与凭据，隔离调用方后续修改。
   * @param value 待保存的设置与凭据。
   * @param signal 用于在写入前取消操作的信号。
   */
  async write(value: ProviderRuntimeSettings, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted()
    this.value = structuredClone(value)
  }
}
