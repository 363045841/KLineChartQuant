/** 导航历史 state 的读写与校验：只接受当前契约定义的层快照。 */
import { isScriptEditorPage } from '@vue-src/composables/chart/scriptEditor/types.js'
import { isSettingsPageId } from '@vue-src/components/settings/types.js'
import { isMobileMenuId } from '@vue-src/features/mobile-menu/types.js'
import type { NavigationHistoryState, NavigationLayer } from '../types.js'

/** history.state 中保存导航快照的命名空间键。 */
export const NAVIGATION_HISTORY_KEY = 'kcqNavigation'

/** 是否为普通对象记录。 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 校验对象只包含 kind 与允许的字段。 */
function hasOnlyKindFields(record: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(record).every((key) => key === 'kind' || allowed.includes(key))
}

/** 校验无载荷层没有多余字段。 */
function parseVoidLayer(
  record: Record<string, unknown>,
  kind:
    | 'agentSessions'
    | 'commandPalette'
    | 'batchStock'
    | 'periodSheet'
    | 'layoutSheet'
    | 'workspaceTabs',
): NavigationLayer {
  if (!hasOnlyKindFields(record, [])) {
    throw new Error(`Invalid ${kind} navigation layer: unexpected fields.`)
  }
  switch (kind) {
    case 'agentSessions':
      return { kind: 'agentSessions' }
    case 'commandPalette':
      return { kind: 'commandPalette' }
    case 'batchStock':
      return { kind: 'batchStock' }
    case 'periodSheet':
      return { kind: 'periodSheet' }
    case 'layoutSheet':
      return { kind: 'layoutSheet' }
    case 'workspaceTabs':
      return { kind: 'workspaceTabs' }
  }
}

/** 校验单个层载荷与契约一致。 */
function parseLayer(value: unknown): NavigationLayer {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    throw new Error('Invalid navigation layer: expected an object with a string kind.')
  }
  const kind = value.kind
  switch (kind) {
    case 'settings': {
      if (!hasOnlyKindFields(value, ['target'])) {
        throw new Error('Invalid settings navigation layer: unexpected fields.')
      }
      if (value.target === undefined) return { kind: 'settings' }
      if (!isRecord(value.target) || typeof value.target.page !== 'string') {
        throw new Error('Invalid settings navigation layer: target.page must be a string.')
      }
      if (!isSettingsPageId(value.target.page)) {
        throw new Error(`Unknown settings page: ${value.target.page}`)
      }
      if (value.target.item !== undefined && typeof value.target.item !== 'string') {
        throw new Error('Invalid settings navigation layer: target.item must be a string.')
      }
      return {
        kind: 'settings',
        target:
          value.target.item === undefined
            ? { page: value.target.page }
            : { page: value.target.page, item: value.target.item },
      }
    }
    case 'scriptEditor': {
      if (!hasOnlyKindFields(value, ['target'])) {
        throw new Error('Invalid scriptEditor navigation layer: unexpected fields.')
      }
      if (value.target === undefined) return { kind: 'scriptEditor' }
      if (!isRecord(value.target) || typeof value.target.page !== 'string') {
        throw new Error('Invalid scriptEditor navigation layer: target.page must be a string.')
      }
      if (!hasOnlyKindFields(value.target, ['page'])) {
        throw new Error('Invalid scriptEditor navigation layer: unexpected target fields.')
      }
      if (!isScriptEditorPage(value.target.page)) {
        throw new Error(`Unknown script editor page: ${value.target.page}`)
      }
      return { kind: 'scriptEditor', target: { page: value.target.page } }
    }
    case 'panel': {
      if (!hasOnlyKindFields(value, ['panelId']) || typeof value.panelId !== 'string') {
        throw new Error('Invalid panel navigation layer: panelId must be a string.')
      }
      return { kind: 'panel', panelId: value.panelId }
    }
    case 'drawingSettings': {
      if (!hasOnlyKindFields(value, ['drawingId']) || typeof value.drawingId !== 'string') {
        throw new Error('Invalid drawingSettings navigation layer: drawingId must be a string.')
      }
      return { kind: 'drawingSettings', drawingId: value.drawingId }
    }
    case 'mobileMenu': {
      if (!hasOnlyKindFields(value, ['menu']) || typeof value.menu !== 'string') {
        throw new Error('Invalid mobileMenu navigation layer: menu must be a string.')
      }
      if (!isMobileMenuId(value.menu)) {
        throw new Error(`Unknown mobile menu: ${value.menu}`)
      }
      return { kind: 'mobileMenu', menu: value.menu }
    }
    case 'agentSessions':
    case 'commandPalette':
    case 'batchStock':
    case 'periodSheet':
    case 'layoutSheet':
    case 'workspaceTabs':
      return parseVoidLayer(value, kind)
    default:
      throw new Error(`Unknown navigation layer kind: ${kind}`)
  }
}

/**
 * 解析层栈快照。
 * @param value history.state 中 kcqNavigation 的原始值。
 * @returns 完整校验后的只读层栈。
 */
export function parseNavigationLayers(value: unknown): readonly NavigationLayer[] {
  if (!Array.isArray(value)) {
    throw new Error('Invalid navigation history state: kcqNavigation must be an array.')
  }
  return value.map((item) => parseLayer(item))
}

/**
 * 从 history.state 提取导航层栈。
 * @param state 浏览器 history.state 原始值。
 * @returns 层栈；没有本服务数据时返回 null。
 */
export function readNavigationState(state: unknown): readonly NavigationLayer[] | null {
  if (!isRecord(state) || !(NAVIGATION_HISTORY_KEY in state)) return null
  return parseNavigationLayers(state[NAVIGATION_HISTORY_KEY])
}

/**
 * 把层栈快照合并到已有 history.state，保留宿主自己的字段。
 * @param current 当前 history.state 原始值。
 * @param layers 完整层栈快照。
 * @returns 新的 history.state 对象。
 */
export function writeNavigationState(
  current: unknown,
  layers: readonly NavigationLayer[],
): NavigationHistoryState & Record<string, unknown> {
  const base = isRecord(current) ? current : {}
  return { ...base, [NAVIGATION_HISTORY_KEY]: layers }
}
