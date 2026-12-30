/**
 * 宿主桥测试替身：记录 Web 发往 Kotlin 的协议消息并模拟宿主回发。
 */
import type { AndroidShellBridge } from '../../types.js'

export class FakeAndroidHostBridge implements AndroidShellBridge {
  readonly messages: string[] = []
  onmessage: AndroidShellBridge['onmessage'] = null

  /**
   * 记录一条 Web 发出的协议消息。
   *
   * @param message 协议 JSON 字符串
   */
  postMessage(message: string): void {
    this.messages.push(message)
  }

  /**
   * 模拟宿主向 Web 回发消息。
   *
   * @param data 消息桥事件携带的原始数据
   */
  emit(data: unknown): void {
    this.onmessage?.({ data })
  }

  /**
   * 解析并返回已发送的全部协议消息。
   *
   * @returns 每条消息的 JSON 反序列化结果
   */
  parsedMessages(): unknown[] {
    return this.messages.map((message): unknown => JSON.parse(message))
  }
}
