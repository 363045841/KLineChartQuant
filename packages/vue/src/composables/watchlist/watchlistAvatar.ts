/** 自选行图标辅助函数：色板散列复用商品品牌图标模块，避免两处维护。 */
import {
  AVATAR_PALETTE_SIZE,
  symbolPaletteIndex,
} from '@vue-src/components/symbol/logo/impl/resolveSymbolLogo.js'

export { AVATAR_PALETTE_SIZE, symbolPaletteIndex }

/**
 * 取品种代码首字符作为纯代码首字标识。
 *
 * @param symbol - 品种代码
 */
export function symbolInitial(symbol: string): string {
  const trimmed = symbol.trim()
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : '?'
}
