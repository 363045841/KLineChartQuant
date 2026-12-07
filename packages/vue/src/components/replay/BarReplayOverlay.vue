<!--
  K 线历史回放控制浮层：
  - selecting 态在主图画布叠加跟随光标的垂直裁剪虚线，点击任意历史柱即刻截断；
  - paused / playing 态展示传输控制栏，同步启用指标与 AI Agent 无未来函数隔离。
-->
<template>
  <div v-if="mode !== 'idle'" class="bar-replay-layer">
    <div
      v-if="mode === 'selecting'"
      ref="selectorMaskRef"
      class="bar-replay-selector"
      role="button"
      tabindex="0"
      aria-label="点击任意历史 K 线设定回放起点"
      @pointermove="onSelectorMove"
      @pointerleave="clearHoverCandidate"
      @click.stop="confirmHoverCutoff"
      @keydown.esc.stop="exitReplay"
    >
      <div
        v-if="hoverCandidate"
        class="bar-replay-scissor"
        :style="{ transform: `translateX(${hoverCandidate.x}px)` }"
      >
        <span class="bar-replay-scissor__tag">
          <IconTablerCut class="bar-replay-scissor__icon" aria-hidden="true" />
          <span>{{ formatReplayDateLabel(hoverCandidate.timestamp) }}</span>
        </span>
      </div>
    </div>

    <div class="bar-replay-dock" role="toolbar" aria-label="K 线历史回放控制栏" @pointerdown.stop>
      <template v-if="mode === 'selecting'">
        <span class="bar-replay-dock__lead" title="点击主图任意历史 K 线作为回放切点">
          <IconTablerCut class="bar-replay-dock__icon" aria-hidden="true" />
          <span class="bar-replay-dock__hint">点选切点</span>
        </span>
        <BaseButton size="sm" variant="chip" aria-label="30 根前" @click="applyOffsetCutoff(30)">-30</BaseButton>
        <BaseButton size="sm" variant="chip" aria-label="60 根前" @click="applyOffsetCutoff(60)">-60</BaseButton>
        <BaseButton size="sm" variant="chip" aria-label="半程切点" @click="applyMidpointCutoff">50%</BaseButton>
      </template>

      <template v-else>
        <BaseTooltip content="重新选择回放切点" placement="bottom">
          <BaseIconButton label="重选切点" @click="enterSelecting">
            <IconTablerCut aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>

        <BaseTooltip :content="mode === 'playing' ? '暂停回放' : '播放回放'" placement="bottom">
          <button
            type="button"
            class="bar-replay-dock__play"
            :aria-label="mode === 'playing' ? '暂停回放' : '播放回放'"
            :disabled="atEnd"
            @click="togglePlay"
          >
            <IconTablerPlayerPause v-if="mode === 'playing'" aria-hidden="true" />
            <IconTablerPlayerPlay v-else aria-hidden="true" />
          </button>
        </BaseTooltip>

        <BaseTooltip content="单步推进一根 K 线" placement="bottom">
          <BaseIconButton label="下一根 K 线" :disabled="atEnd" @click="stepOnce">
            <IconTablerPlayerTrackNext aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>

        <BaseTooltip content="切换回放倍速" placement="bottom">
          <BaseButton size="sm" variant="chip" aria-label="切换回放倍速" @click="cycleSpeed">
            <span class="bar-replay-dock__num">{{ currentSpeed.label }}</span>
          </BaseButton>
        </BaseTooltip>

        <span class="bar-replay-dock__divider" aria-hidden="true" />

        <span class="bar-replay-dock__status">
          <span class="bar-replay-dock__num">{{ cutoffDateLabel }}</span>
          <span class="bar-replay-dock__progress bar-replay-dock__num">
            {{ currentBarOrder }}/{{ totalBarCount }}
          </span>
        </span>

        <BaseTooltip content="无未来函数保护：指标与 AI 智能体严格隔离截断点之后的未来 K 线" placement="bottom">
          <span class="bar-replay-dock__shield" role="img" aria-label="无未来函数保护已开启">
            <IconTablerShieldCheck aria-hidden="true" />
          </span>
        </BaseTooltip>

        <BaseTooltip content="跳回实时最新 K 线" placement="bottom">
          <BaseIconButton label="回到实时" @click="exitReplay">
            <IconTablerPlayerSkipForward aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </template>

      <BaseTooltip content="退出历史回放" placement="bottom">
        <BaseIconButton label="退出历史回放" @click="exitReplay">
          <IconTablerX aria-hidden="true" />
        </BaseIconButton>
      </BaseTooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    type BarReplayController,
    formatReplayDateLabel,
    type ReplayUiMode,
    useBarReplay,
  } from '@vue-src/composables/chart/useBarReplay.js'
  import { toRef } from 'vue'
  import IconTablerCut from '~icons/tabler/cut'
  import IconTablerPlayerPause from '~icons/tabler/player-pause'
  import IconTablerPlayerPlay from '~icons/tabler/player-play'
  import IconTablerPlayerSkipForward from '~icons/tabler/player-skip-forward'
  import IconTablerPlayerTrackNext from '~icons/tabler/player-track-next'
  import IconTablerShieldCheck from '~icons/tabler/shield-check'
  import IconTablerX from '~icons/tabler/x'

  export type { BarReplayController, ReplayUiMode }

  const props = defineProps<{
    controller: BarReplayController | null
    active: boolean
  }>()

  const emit = defineEmits<{
    'update:active': [active: boolean]
  }>()

  const {
    mode,
    selectorMaskRef,
    hoverCandidate,
    currentSpeed,
    totalBarCount,
    currentBarOrder,
    atEnd,
    cutoffDateLabel,
    enterSelecting,
    applyOffsetCutoff,
    applyMidpointCutoff,
    onSelectorMove,
    clearHoverCandidate,
    confirmHoverCutoff,
    togglePlay,
    stepOnce,
    cycleSpeed,
    exitReplay,
  } = useBarReplay(toRef(props, 'controller'), toRef(props, 'active'), (next) =>
    emit('update:active', next),
  )
</script>

<style scoped>
  .bar-replay-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: var(--klc-z-index-popover, 1010);
  }

  .bar-replay-selector {
    position: absolute;
    inset: 0;
    pointer-events: auto;
    cursor: crosshair;
  }

  .bar-replay-scissor {
    position: absolute;
    top: 0;
    bottom: var(--klc-space-24, 24px);
    left: 0;
    width: 0;
    border-left: 1px dashed var(--klc-color-ui-accent);
    pointer-events: none;
  }

  .bar-replay-scissor__tag {
    position: absolute;
    bottom: var(--klc-space-32, 32px);
    left: var(--klc-space-6, 6px);
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    padding: var(--klc-space-2, 2px) var(--klc-space-8, 8px);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent, var(--klc-color-ui-background));
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 16px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .bar-replay-scissor__icon {
    width: 12px;
    height: 12px;
  }

  .bar-replay-dock {
    position: absolute;
    right: var(--klc-space-16, 16px);
    top: var(--klc-space-8, 8px);
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    max-width: calc(100% - var(--klc-space-24, 24px));
    padding: var(--klc-space-4, 4px) var(--klc-space-6, 6px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    background: var(--klc-color-ui-background);
    box-shadow: var(--klc-shadow-popover, none);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    pointer-events: auto;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .bar-replay-dock::-webkit-scrollbar {
    display: none;
  }

  .bar-replay-dock__lead {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    padding: 0 var(--klc-space-4, 4px);
    color: var(--klc-color-ui-accent);
    white-space: nowrap;
  }

  .bar-replay-dock__hint {
    color: var(--klc-color-ui-muted);
  }

  .bar-replay-dock__icon {
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
  }

  .bar-replay-dock__play {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent, var(--klc-color-ui-background));
    cursor: pointer;
    flex: 0 0 auto;
  }

  .bar-replay-dock__play:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .bar-replay-dock__divider {
    width: 1px;
    height: var(--klc-space-16, 16px);
    background: var(--klc-color-border-light);
    flex: 0 0 auto;
    margin: 0 var(--klc-space-2, 2px);
  }

  .bar-replay-dock__status {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    white-space: nowrap;
    padding: 0 var(--klc-space-4, 4px);
  }

  .bar-replay-dock__progress {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .bar-replay-dock__shield {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: var(--klc-radius-sm, 4px);
    background: color-mix(
      in srgb,
      var(--klc-color-performance-positive, var(--klc-color-ui-accent)) 14%,
      transparent
    );
    color: var(--klc-color-performance-positive, var(--klc-color-ui-accent));
    flex: 0 0 auto;
  }

  .bar-replay-dock__num {
    font-variant-numeric: tabular-nums;
  }
</style>
