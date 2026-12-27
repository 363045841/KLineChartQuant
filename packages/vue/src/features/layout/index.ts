/**
 * 响应式布局模式能力入口。
 */
export {
  COMPACT_LAYOUT_MAX_WIDTH,
  LAYOUT_MODE,
  type LayoutMode,
  type LayoutModeService,
} from './types.js'
export {
  provideLayoutMode,
  resolveLayoutMode,
  useLayoutMode,
  useOrProvideLayoutMode,
} from './impl/layoutMode.js'
