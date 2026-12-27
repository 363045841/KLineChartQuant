/** 导航历史 state 的读写与校验：只接受当前契约定义的层快照。 */
import { isScriptEditorPage } from '@vue-src/composables/chart/scriptEditor/types.js'
import { isSettingsPageId } from '@vue-src/components/settings/types.js'
import { isIndicatorSelectorPage } from '@vue-src/components/indicator/types.js'
import type { NavigatorTarget } from '@vue-src/components/common/navigation/types.js'
import { isMobileMenuId } from '@vue-src/features/mobile-menu/types.js'
import type { NavigationHistoryState, NavigationLayer } from '../types.js'

/** 校验任意 Navigator 层的 kind 与声明字段，并解析可选 target。 */
function parseTarget(
  value: Record<string, unknown>,
  allowed: readonly string[],
  kind: string,
): NavigatorTarget | undefined {
  if (!hasOnlyKindFields(value, [...allowed, 'target'])) {
    throw new Error(`Invalid ${kind} navigation layer: unexpected fields.`)
  }
  if (!('target' in value) || value.target === undefined) return undefined
  if (!isRecord(value.target) || typeof value.target.page !== 'string') {
    throw new Error(`Invalid ${kind} navigation layer: target.page must be a string.`)
  }
  if (!hasOnlyKindFields(value.target, ['page', 'item'])) {
    throw new Error(`Invalid ${kind} navigation layer: unexpected target fields.`)
  }
  if (value.target.item !== undefined && typeof value.target.item !== 'string') {
    throw new Error(`Invalid ${kind} navigation layer: target.item must be a string.`)
  }
  return value.target.item === undefined
    ? { page: value.target.page }
    : { page: value.target.page, item: value.target.item }
}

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
      const target = parseTarget(value, [], 'settings')
      if (!target) return { kind: 'settings' }
      if (!isSettingsPageId(target.page)) {
        throw new Error(`Unknown settings page: ${target.page}`)
      }
      return {
        kind: 'settings',
        target:
          target.item === undefined ? { page: target.page } : { page: target.page, item: target.item },
      }
    }
    case 'indicatorSelector': {
      const target = parseTarget(value, [], 'indicatorSelector')
      if (!target) return { kind: 'indicatorSelector' }
      if (!isIndicatorSelectorPage(target.page)) {
        throw new Error(`Unknown indicator selector page: ${target.page}`)
      }
      return {
        kind: 'indicatorSelector',
        target:
          target.item === undefined ? { page: target.page } : { page: target.page, item: target.item },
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
      if (typeof value.drawingId !== 'string') {
        throw new Error('Invalid drawingSettings navigation layer: drawingId must be a string.')
      }
      const target = parseTarget(value, ['drawingId'], 'drawingSettings')
      return target
        ? { kind: 'drawingSettings', drawingId: value.drawingId, target }
        : { kind: 'drawingSettings', drawingId: value.drawingId }
    }
    case 'symbolSearch': {
      if (
        typeof value.owner !== 'string' ||
        (value.mode !== 'symbol' && value.mode !== 'compare')
      ) {
        throw new Error('Invalid symbolSearch navigation layer: owner and mode are required.')
      }
      const target = parseTarget(value, ['owner', 'mode'], 'symbolSearch')
      return target
        ? { kind: 'symbolSearch', owner: value.owner, mode: value.mode, target }
        : { kind: 'symbolSearch', owner: value.owner, mode: value.mode }
    }
    case 'alertScriptSelector': {
      const target = parseTarget(value, [], 'alertScriptSelector')
      return target ? { kind: 'alertScriptSelector', target } : { kind: 'alertScriptSelector' }
    }
    case 'indicatorTemplate': {
      if (typeof value.owner !== 'string') {
        throw new Error('Invalid indicatorTemplate navigation layer: owner must be a string.')
      }
      const target = parseTarget(value, ['owner'], 'indicatorTemplate')
      return target
        ? { kind: 'indicatorTemplate', owner: value.owner, target }
        : { kind: 'indicatorTemplate', owner: value.owner }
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
