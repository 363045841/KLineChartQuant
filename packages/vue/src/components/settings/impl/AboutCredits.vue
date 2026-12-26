<!-- 关于页的开源致谢列表：按分组列出第三方库的名称、版本与许可证。 -->
<template>
  <div class="settings-about__credits-content">
    <template v-for="section in credits" :key="section.id">
      <div class="settings-about__credits-title">{{ section.title }}</div>
      <a
        v-for="credit in section.items"
        :key="credit.name"
        class="settings-about__credit"
        :href="credit.url"
        target="_blank"
        rel="noopener noreferrer"
        :title="credit.url"
      >
        <span class="settings-about__credit-name">{{ credit.name }}</span>
        <span class="settings-about__credit-meta">{{ credit.version }} · {{ credit.license }}</span>
      </a>
    </template>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-about.css'
  import { getOpenSourceCredits } from '@vue-src/credits/openSourceCredits.js'

  const credits = getOpenSourceCredits()
</script>
