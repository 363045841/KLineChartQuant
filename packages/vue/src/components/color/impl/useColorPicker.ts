// 管理取色浮层、Token 色块和会话内共享的自定义颜色。
import {
  COLOR_PICKER_COMMON_TOKENS,
  COLOR_PICKER_CSS_VARS,
  normalizeColorValue,
  scriptColorTokenCssVar,
} from '@363045841yyt/klinechart-core'
import { useAnchoredPopover } from '@vue-src/composables/overlay/useAnchoredPopover.js'
import { useFullscreenTeleportTarget } from '@vue-src/composables/ui/useFullscreenTeleportTarget.js'
import { computed, nextTick, onBeforeUnmount, ref, type CSSProperties } from 'vue'
import type { ColorPickerProps, PickerColor, ScreenEyeDropper } from '../types.js'
import { parsePickerColor, pickerColorToHex } from './colorSpace.js'

const customColors = ref<string[]>([])
const MAX_CUSTOM_COLORS = 12
const commonColors = COLOR_PICKER_COMMON_TOKENS.map(({ path, label }) => ({
  token: `@token:${path}`,
  label,
}))

/** 连接颜色输入与浮层交互，所有颜色修改通过 emit 交给调用方。 */
export function useColorPicker(props: ColorPickerProps, emitColor: (color: string) => void) {
  const triggerRef = ref<HTMLElement | null>(null)
  const panelRef = ref<HTMLElement | null>(null)
  const draft = ref('')
  const invalid = ref(false)
  const picking = ref(false)
  const color = ref<PickerColor>({ hue: 0, saturation: 0, brightness: 0, alpha: 1 })
  const hueColor = computed(() => `hsl(${color.value.hue} 100% 50%)`)
  const opaqueColor = computed(() => pickerColorToHex({ ...color.value, alpha: 1 }))
  const cursorStyle = computed(() => ({
    left: `${color.value.saturation * 100}%`,
    top: `${(1 - color.value.brightness) * 100}%`,
  }))
  const teleportTarget = useFullscreenTeleportTarget()
  let abortController: AbortController | undefined
  const eyeDropper = ref<ScreenEyeDropper | null>(null)
  const screenError = ref('')
  /** 开关、点外关闭、Esc、焦点归还与定位统一走共享 overlay 栈。 */
  const popover = useAnchoredPopover({
    trigger: triggerRef,
    panel: panelRef,
    placement: () => 'bottom',
    align: 'start',
    offset: () => 4,
    disabled: () => props.disabled === true,
    maxHeight: () => 'min(420px, calc(100vh - 24px))',
    onOpen: () => {
      invalid.value = false
      screenError.value = ''
      const preview = triggerRef.value?.querySelector<HTMLElement>('.color-picker__preview')
      const background = preview ? getComputedStyle(preview).backgroundColor : ''
      // 主题 Token/别名和显式 CSS 变量都先读取预览计算色，草稿只显示实际颜色值。
      const usesThemeColor =
        props.modelValue.trimStart().startsWith('var(') ||
        props.modelValue.trimStart().startsWith('@')
      draft.value = usesThemeColor && background.length > 0 ? background : props.modelValue
      if (preview) syncColor(background)
      // 浏览器支持时才展示额外的屏幕取色入口。
      if (window.EyeDropper) eyeDropper.value = new window.EyeDropper()
      void nextTick(() => {
        panelRef.value?.querySelector<HTMLElement>('.color-picker__plane')?.focus()
      })
    },
    onClose: () => abortController?.abort(),
  })
  const isOpen = popover.open
  /** 面板样式：Token 色值与浮层定位合并；显式标 CSSProperties，声明文件才能引用 vue 的公开类型。 */
  const panelStyle = computed<CSSProperties>(() => ({
    ...COLOR_PICKER_CSS_VARS,
    ...popover.panelBindings.value.style,
  }))
  /** 浮层属性已含 style；面板样式统一由 panelStyle 合并主题变量。 */
  const panelAttributes = computed(() => {
    const { style: _style, ...attributes } = popover.panelBindings.value
    return attributes
  })

  /** 关闭面板；onClose 会取消尚未完成的屏幕取色。 */
  function close(restoreFocus = false) {
    popover.hide({ restoreFocus })
  }

  /** 选中颜色并关闭面板；所有写入值先经唯一颜色值解析器规范化。 */
  function select(color: string) {
    emitColor(normalizeColorValue(color))
    close(true)
  }

  /** 把 Token 表达式换成 CSS 变量预览，普通颜色原样交给浏览器。 */
  function colorPreview(value: string): string {
    return scriptColorTokenCssVar(value) ?? value
  }

  /** 从 Token 渲染后的色块读取实际颜色，保持当前主题的颜色语义。 */
  function selectCommon(tokenColor: string, event: MouseEvent) {
    const value =
      props.preserveTokens === false && event.currentTarget instanceof HTMLElement
        ? getComputedStyle(event.currentTarget).backgroundColor
        : tokenColor
    select(value)
  }

  /** 校验并添加颜色，最多保留最近的十二种供所有实例复用。 */
  function addColor(input: string) {
    let value: string
    try {
      value = normalizeColorValue(input)
    } catch {
      invalid.value = true
      return
    }
    customColors.value = [value, ...customColors.value.filter((item) => item !== value)].slice(
      0,
      MAX_CUSTOM_COLORS,
    )
    select(value)
  }

  /** 同步色板坐标；无彩色保持色相，方便从灰色继续调色。 */
  function syncColor(value: string) {
    const parsed = parsePickerColor(value)
    if (!parsed) return
    if (parsed.saturation === 0) parsed.hue = color.value.hue
    color.value = parsed
  }

  /** 将移动后的色板颜色实时写入调用方，保持浮层打开。 */
  function applyColor() {
    draft.value = pickerColorToHex(color.value)
    invalid.value = false
    emitColor(draft.value)
  }

  /** 将指针位置限制在色板内，拖动时连续改变饱和度和明度。 */
  function moveOnPlane(event: PointerEvent) {
    const plane = event.currentTarget
    if (!(plane instanceof HTMLElement)) return
    if (event.type === 'pointermove' && !plane.hasPointerCapture(event.pointerId)) return
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return
      event.preventDefault()
      plane.focus()
      plane.setPointerCapture(event.pointerId)
    }
    const rect = plane.getBoundingClientRect()
    color.value.saturation = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    color.value.brightness = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    applyColor()
  }

  /** 指针抬起或取消时结束拖动，鼠标和触屏共用 Pointer Capture。 */
  function endPlaneDrag(event: PointerEvent) {
    const plane = event.currentTarget
    if (plane instanceof HTMLElement && plane.hasPointerCapture(event.pointerId)) {
      plane.releasePointerCapture(event.pointerId)
    }
  }

  /** 方向键调整色板位置，Shift 加快步进。 */
  function onPlaneKey(event: KeyboardEvent) {
    const step = event.shiftKey ? 0.1 : 0.01
    switch (event.key) {
      case 'ArrowLeft':
        color.value.saturation = Math.max(0, color.value.saturation - step)
        break
      case 'ArrowRight':
        color.value.saturation = Math.min(1, color.value.saturation + step)
        break
      case 'ArrowDown':
        color.value.brightness = Math.max(0, color.value.brightness - step)
        break
      case 'ArrowUp':
        color.value.brightness = Math.min(1, color.value.brightness + step)
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
    applyColor()
  }

  /** 将色相或透明度滑条的位置映射到颜色并实时预览。 */
  function onSliderInput(event: Event, channel: 'hue' | 'alpha') {
    if (!(event.target instanceof HTMLInputElement)) return
    color.value[channel] = Number(event.target.value)
    applyColor()
  }

  /** 手动编辑颜色值后同步色板与预览，非法输入保留给用户修正。 */
  function onDraftChange() {
    const raw = draft.value.trim()
    let value: string
    try {
      value = normalizeColorValue(raw)
    } catch {
      invalid.value = true
      return
    }
    invalid.value = false
    draft.value = value
    syncColor(value)
    emitColor(value)
  }

  /** 使用浏览器 EyeDropper 读取屏幕颜色，取消时保持当前颜色。 */
  async function pickScreen() {
    if (!eyeDropper.value || picking.value) return
    abortController = new AbortController()
    screenError.value = ''
    picking.value = true
    try {
      const result = await eyeDropper.value.open({ signal: abortController.signal })
      if (isOpen.value) addColor(result.sRGBHex)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        draft.value = props.modelValue
        invalid.value = false
        screenError.value = '屏幕取色未完成，请重试'
      }
    } finally {
      picking.value = false
    }
  }

  onBeforeUnmount(() => {
    abortController?.abort()
    close()
  })
  return {
    triggerRef,
    panelRef,
    isOpen,
    draft,
    invalid,
    picking,
    color,
    hueColor,
    opaqueColor,
    cursorStyle,
    teleportTarget,
    panelStyle,
    panelAttributes,
    triggerBindings: popover.triggerBindings,
    onTriggerClick: popover.onTriggerClick,
    commonColors,
    customColors,
    colorPreview,
    eyeDropper,
    screenError,
    close,
    select,
    selectCommon,
    addColor,
    moveOnPlane,
    endPlaneDrag,
    onPlaneKey,
    onSliderInput,
    onDraftChange,
    pickScreen,
  }
}
