/**
 * 宿主外壳能力的 provide/inject 接线。
 */
import { inject, onScopeDispose, provide } from 'vue'
import { HOST_SHELL, type HostShell } from '../types.js'
import { createHostShellRuntime } from './createHostShell.js'

/**
 * 在当前应用作用域创建并提供唯一的宿主外壳能力。
 *
 * @returns 供子树注入的外壳服务实例
 */
export function provideHostShell(): HostShell {
  const runtime = createHostShellRuntime()
  provide(HOST_SHELL, runtime.shell)
  onScopeDispose(runtime.dispose)
  return runtime.shell
}

/**
 * 读取父级提供的宿主外壳能力；缺失时显式失败。
 *
 * @returns 宿主外壳服务实例
 */
export function useHostShell(): HostShell {
  const service = inject(HOST_SHELL, null)
  if (!service) throw new Error('HostShell was not provided by the host')
  return service
}

/**
 * 优先复用父级宿主外壳能力，没有时为当前独立图表创建一份。
 *
 * @returns 当前组件子树使用的宿主外壳服务
 */
export function useOrProvideHostShell(): HostShell {
  const shared = inject(HOST_SHELL, null)
  return shared ?? provideHostShell()
}
