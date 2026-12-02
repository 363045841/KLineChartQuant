/**
 * 警报模块公共出口：契约、状态推导与三套存储装配。
 */
export { openBrowserAlertStore } from './impl/indexedDbStore.js'
export type { BrowserAlertStoreOptions } from './impl/indexedDbStore.js'
export { createMemoryAlertStore } from './impl/memoryStore.js'
export type { MemoryAlertStoreOptions } from './impl/memoryStore.js'
export { createAlertRuntime } from './impl/createAlertRuntime.js'
export type { AlertRuntimeOptions } from './impl/createAlertRuntime.js'
export { createAlertService } from './impl/createAlertService.js'
export { alertStatus } from './impl/alertStatus.js'
export {
  ALERT_TEMPLATE_TOKEN_IDS,
  createAlertTemplateValues,
  renderAlertTemplate,
} from './template.js'
export type {
  AlertTemplateBar,
  AlertTemplateInput,
  AlertTemplateToken,
  AlertTemplateValues,
} from './template.js'
export type {
  AlertChannel,
  AlertDraft,
  AlertFrequency,
  AlertRule,
  AlertRuleId,
  AlertRuleRepository,
  AlertService,
  AlertStatus,
  AlertStore,
  AlertTrigger,
  AlertTriggerDraft,
  AlertTriggerRepository,
  AlertTriggerWindow,
} from './types.js'
