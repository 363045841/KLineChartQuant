<!-- 关于设置页：居中的品牌信息卡片、外部入口与开源致谢。 -->
<template>
  <div class="settings-page settings-about">
    <section class="settings-about__card">
      <div class="settings-about__identity">
        <div class="settings-about__logo-frame">
          <img
            class="settings-about__logo"
            :src="greenMarkUrl"
            alt=""
            aria-hidden="true"
            draggable="false"
          />
        </div>
        <h2 class="settings-about__name">{{ APP_NAME }}</h2>
        <SettingsItemTarget
          tag="p"
          class="settings-about__version"
          :item-id="ABOUT_SETTING_ITEMS.version.id"
          :full-bleed="false"
        >
          {{ ABOUT_SETTING_ITEMS.version.label }} {{ APP_VERSION }}
        </SettingsItemTarget>
      </div>

      <div class="settings-about__actions">
        <SettingsItemTarget
          tag="a"
          class="settings-about__action"
          :item-id="ABOUT_SETTING_ITEMS.github.id"
          :full-bleed="false"
          :href="APP_GITHUB_URL"
          target="_blank"
          rel="noopener noreferrer"
        >
          <IconBrandGithub class="settings-about__action-icon" :size="16" aria-hidden="true" />
          <span>{{ ABOUT_SETTING_ITEMS.github.label }}</span>
        </SettingsItemTarget>
        <SettingsItemTarget
          tag="button"
          type="button"
          class="settings-about__action settings-about__credits-toggle"
          :item-id="ABOUT_SETTING_ITEMS.credits.id"
          :full-bleed="false"
          :aria-expanded="creditsOpen"
          :aria-controls="creditsId"
          @click="creditsOpen = !creditsOpen"
        >
          <IconChevronRight
            class="settings-about__action-icon settings-about__expand-icon"
            :size="16"
            aria-hidden="true"
          />
          <span>{{ ABOUT_SETTING_ITEMS.credits.label }}</span>
        </SettingsItemTarget>
      </div>

      <div
        :id="creditsId"
        class="settings-about__credits-panel"
        :class="{ 'is-open': creditsOpen }"
        :inert="creditsOpen ? undefined : true"
        :aria-hidden="creditsOpen ? undefined : 'true'"
      >
        <div class="settings-about__credits-list"><AboutCredits /></div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-about.css'
  import { IconBrandGithub, IconChevronRight } from '@vue-src/icons/index.js'
  import greenMarkUrl from '@vue-src/workspace/assets/kcq-button-mark-green.svg'
  import { ref, useId } from 'vue'
  import AboutCredits from './AboutCredits.vue'
  import { APP_GITHUB_URL, APP_NAME, APP_VERSION } from './aboutMetadata.js'
  import SettingsItemTarget from './SettingsItemTarget.vue'
  import { ABOUT_SETTING_ITEMS } from './settingsCatalog.js'

  const creditsId = `settings-about-credits-${useId()}`
  const creditsOpen = ref(false)
</script>
