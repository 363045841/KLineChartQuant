/**
 * 图表字体配置
 * 字体栈：HarmonyOS Sans（与工作台 UI 字族同源）-> 系统现代几何无衬线回退栈
 * DOM 与 Canvas 共用同一套清晰几何数字与文本字体，保证刻度轴、十字线标签与工具栏字形锐利统一
 */

/** 数字和文本的标准字体栈 */
export const FONT_FAMILY =
  "'HarmonyOS Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"

/** 获取指定字号的字体字符串，用于 Canvas ctx.font */
export function getFont(size: number, options?: { bold?: boolean }): string {
  const weight = options?.bold ? 'bold ' : ''
  return `${weight}${size}px ${FONT_FAMILY}`
}
