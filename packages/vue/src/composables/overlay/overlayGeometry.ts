/** 浮层共享几何契约：定位计算与 CSS 约束共用同一组视口安全边距和限高。 */

/** 浮层与视口边缘的安全距离，与 --klc-space-8 对齐。 */
export const OVERLAY_VIEWPORT_INSET = 8

/** 浮层最大高度：限制在 420px，并预留三倍视口安全边距。 */
export const OVERLAY_MAX_BLOCK_SIZE = `min(420px, calc(100vh - ${OVERLAY_VIEWPORT_INSET * 3}px))`
