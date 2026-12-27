/**
 * 宿主外壳能力对工作台与图表暴露的入口。
 */
export { HOST_SHELL } from './types.js'
export type {
  AndroidShellBridge,
  BrowserFullscreenPort,
  HostShell,
  HostShellRuntime,
  ShellStateMessage,
  ShellStateSnapshot,
} from './types.js'
export { provideHostShell, useHostShell, useOrProvideHostShell } from './impl/useHostShell.js'
