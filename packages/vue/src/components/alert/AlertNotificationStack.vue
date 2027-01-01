<!--
  警报通知栈：右下角展示应用内渠道的实时警报。
  - 卡片骨架与信息层级跟随站内 toast（固定宽度、elevation + hairline、图标 / 正文 / 关闭）；
  - 最新一条在最上；悬停或键盘聚焦时暂停自动关闭；
  - 价格与右键菜单、表单共用同一格式化入口，不在这里拼第二套读数。
-->
<template>
  <section
    class="alert-notification-stack"
    role="log"
    aria-live="polite"
    aria-relevant="additions text"
    @pointerenter="pauseTimers"
    @pointerleave="resumeTimers"
    @focusin="pauseTimers"
    @focusout="onFocusOut"
  >
    <TransitionGroup name="alert-card">
      <article
        v-for="trigger in visible"
        :key="trigger.id"
        class="alert-card"
        :data-alert-trigger-id="trigger.id"
        @keydown.escape.stop.prevent="dismiss(trigger.id)"
      >
        <span class="alert-card__icon"><IconTablerBell aria-hidden="true" /></span>

        <div class="alert-card__body">
          <p class="alert-card__head">
            <span class="alert-card__symbol">{{ trigger.ticker }} · {{ formatKLinePeriod(trigger.period) }}</span>
            <span class="alert-card__time">{{ formatTime(trigger.triggeredAt) }}</span>
          </p>
          <p class="alert-card__message">{{ trigger.message }}</p>
        </div>

        <BaseButton
          variant="ghost"
          size="icon-xs"
          :aria-label="`关闭 ${trigger.ticker} 警报`"
          @click="dismiss(trigger.id)"
        >
          <IconTablerX aria-hidden="true" />
        </BaseButton>
      </article>
    </TransitionGroup>
  </section>
</template>

<script setup lang="ts">
  import type { AlertService, AlertTrigger } from '@363045841yyt/klinechart-core/controllers'
  import { formatKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { IconBell as IconTablerBell, IconX as IconTablerX } from '@vue-src/icons/index.js'
  import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'

  /** 同时在屏的卡片上限；更早的由新卡片顶掉。 */
  const MAX_CARDS = 3
  /** 单张卡片的存活时间；悬停与聚焦期间暂停。 */
  const CARD_LIFETIME_MS = 8000

  const props = defineProps<{ alerts: AlertService }>()

  const visible = shallowRef<readonly AlertTrigger[]>([])
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  /** 每张卡片剩余的可读时长；暂停时按已流逝时间扣减。 */
  const remaining = new Map<number, number>()
  const startedAt = new Map<number, number>()
  let paused = false
  let audio: AudioContext | undefined

  function enableAudio(): void {
    if (typeof AudioContext === 'undefined') return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(console.error)
  }

  function playSound(): void {
    if (audio?.state !== 'running') return
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    const now = audio.currentTime
    tone.frequency.value = 660
    volume.gain.setValueAtTime(0.12, now)
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
    tone.connect(volume).connect(audio.destination)
    tone.start(now)
    tone.stop(now + 0.18)
    tone.onended = () => {
      tone.disconnect()
      volume.disconnect()
    }
  }

  /** 只显示时分秒；完整日期在告警日志里。 */
  function formatTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], { hour12: false })
  }

  /** 开始一张卡片的倒计时，并记录本轮起点。 */
  function startTimer(id: number, duration: number): void {
    remaining.set(id, duration)
    startedAt.set(id, Date.now())
    timers.set(
      id,
      setTimeout(() => dismiss(id), duration),
    )
  }

  /** 移除一张卡片并清理它的计时状态。 */
  function dismiss(id: number): void {
    const timer = timers.get(id)
    if (timer !== undefined) clearTimeout(timer)
    timers.delete(id)
    remaining.delete(id)
    startedAt.delete(id)
    visible.value = visible.value.filter((trigger) => trigger.id !== id)
  }

  /** 新触发插到最前；超过上限时移除最旧的一张。 */
  function push(trigger: AlertTrigger): void {
    visible.value = [trigger, ...visible.value]
    while (visible.value.length > MAX_CARDS) {
      const oldest = visible.value[visible.value.length - 1]
      if (!oldest) break
      dismiss(oldest.id)
    }
    // 暂停期间到达的通知不打表，等恢复后再开始倒计时。
    if (paused) remaining.set(trigger.id, CARD_LIFETIME_MS)
    else startTimer(trigger.id, CARD_LIFETIME_MS)
  }

  /** 悬停或聚焦时冻结所有卡片，剩余时长按已读时间扣减。 */
  function pauseTimers(): void {
    if (paused) return
    paused = true
    const now = Date.now()
    for (const [id, timer] of timers) {
      clearTimeout(timer)
      const elapsed = now - (startedAt.get(id) ?? now)
      remaining.set(id, Math.max(0, (remaining.get(id) ?? CARD_LIFETIME_MS) - elapsed))
    }
    timers.clear()
  }

  /** 指针与焦点都离开后，按剩余时长继续倒计时。 */
  function resumeTimers(): void {
    if (!paused) return
    paused = false
    for (const trigger of visible.value) {
      if (timers.has(trigger.id)) continue
      const left = remaining.get(trigger.id) ?? CARD_LIFETIME_MS
      if (left <= 0) dismiss(trigger.id)
      else startTimer(trigger.id, left)
    }
  }

  /** 焦点移出整个通知栈才恢复计时，栈内切换焦点不算离开。 */
  function onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget instanceof Node && event.currentTarget.contains(next)) return
    resumeTimers()
  }

  watch(
    () => props.alerts,
    (service, _previous, cleanup) => {
      const inApp = service.subscribeNotifications('in-app', push)
      const sound = service.subscribeNotifications('sound', playSound)
      cleanup(() => {
        inApp()
        sound()
        for (const timer of timers.values()) clearTimeout(timer)
        timers.clear()
        remaining.clear()
        startedAt.clear()
        paused = false
        visible.value = []
      })
    },
    { immediate: true },
  )

  onMounted(() => {
    window.addEventListener('pointerdown', enableAudio, { once: true })
    window.addEventListener('keydown', enableAudio, { once: true })
  })

  onBeforeUnmount(() => {
    window.removeEventListener('pointerdown', enableAudio)
    window.removeEventListener('keydown', enableAudio)
    if (audio) void audio.close().catch(console.error)
  })
</script>

<style scoped>
  .alert-notification-stack {
    position: fixed;
    right: var(--klc-space-16);
    bottom: var(--klc-space-16);
    z-index: var(--klc-z-index-toast, 1150);
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
  }

  /* 固定宽度与站内 toast 一致；卡片贴右下，不随内容伸缩。 */
  .alert-card {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--klc-space-12);
    width: min(360px, calc(100vw - 2 * var(--klc-space-16)));
    padding: var(--klc-space-8) var(--klc-space-8) var(--klc-space-8) var(--klc-space-12);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-surface);
    box-shadow: var(--klc-elevation-3), var(--klc-elevation-hairline);
    color: var(--klc-color-ui-text);
  }

  /* 图标独占一列，在整张卡片内水平垂直居中；只做类型提示，不承担涨跌语义。 */
  .alert-card__icon {
    display: grid;
    place-items: center;
    align-self: stretch;
    color: var(--klc-color-ui-muted);
  }

  .alert-card__icon svg {
    width: 16px;
    height: 16px;
  }

  .alert-card__body {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-2);
    min-width: 0;
  }

  .alert-card__head {
    display: flex;
    align-items: baseline;
    gap: var(--klc-space-8);
    margin: 0;
    min-width: 0;
  }

  .alert-card__symbol {
    overflow: hidden;
    font-size: var(--klc-text-label-13-font-size);
    font-weight: var(--klc-text-label-13-font-weight);
    line-height: var(--klc-text-label-13-line-height);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .alert-card__time {
    flex: none;
    margin-left: auto;
    color: var(--klc-color-ui-text-soft);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    font-variant-numeric: tabular-nums;
  }

  /* 消息只占一行，完整内容在告警日志里。 */
  .alert-card__message {
    overflow: hidden;
    margin: 0;
    font-size: var(--klc-text-label-13-font-size);
    line-height: var(--klc-text-label-13-line-height);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .alert-card-enter-active,
  .alert-card-leave-active {
    transition:
      opacity var(--klc-motion-dur-toast) var(--klc-motion-ease-expo),
      translate var(--klc-motion-dur-toast) var(--klc-motion-ease-expo);
  }

  .alert-card-leave-active {
    transition-duration: var(--klc-motion-dur-fast);
  }

  .alert-card-enter-from {
    opacity: 0;
    translate: 0 8px;
  }

  .alert-card-leave-to {
    opacity: 0;
  }
</style>
