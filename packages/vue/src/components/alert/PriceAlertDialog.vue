<!-- 图表价格警报表单：条件、约束与时段的选项来自已注册的价格警报脚本。 -->
<template>
  <BaseModal
    body="form"
    :open="true"
    :title="editing ? '编辑价格警报' : '新建价格警报'"
    size="sm"
    @update:open="!$event && emit('close')"
  >
    <div class="price-alert">
      <AlertSelectField
        label="条件"
        :options="conditions"
        :selected="draft.condition.id"
        @select="selectCondition"
      />
      <div v-if="draft.condition.kind === 'change'" class="price-alert__fields">
        <BaseField label="涨跌幅（%）" v-slot="{ controlAttrs }">
          <BaseInput
            v-bind="controlAttrs"
            v-model="draft.percent"
            type="number"
            :min="input('percent').min"
            :step="input('percent').step"
          />
        </BaseField>
        <BaseField label="K 线根数" v-slot="{ controlAttrs }">
          <BaseInput
            v-bind="controlAttrs"
            v-model="draft.bars"
            type="number"
            :min="input('bars').min"
            :max="input('bars').max"
            :step="input('bars').step"
          />
        </BaseField>
      </div>
      <div v-else-if="draft.condition.kind === 'channel'" class="price-alert__fields">
        <BaseField label="下沿" v-slot="{ controlAttrs }">
          <BaseInput v-bind="controlAttrs" v-model="draft.lower" type="number" :step="input('lower').step" />
        </BaseField>
        <BaseField label="上沿" v-slot="{ controlAttrs }">
          <BaseInput v-bind="controlAttrs" v-model="draft.upper" type="number" :step="input('upper').step" />
        </BaseField>
      </div>
      <BaseField v-else label="价格" v-slot="{ controlAttrs }">
        <BaseInput v-bind="controlAttrs" v-model="draft.price" type="number" :step="input('price').step" />
      </BaseField>
      <AlertSelectField
        label="周期"
        :options="periodOptions"
        :selected="draft.period"
        @select="draft.period = $event"
      />
      <BaseField label="名称" v-slot="{ controlAttrs }">
        <BaseInput v-bind="controlAttrs" v-model="name" />
      </BaseField>
      <AlertSelectField
        label="频率"
        :options="frequencies"
        :selected="draft.frequency"
        @select="selectFrequency"
      />
      <AlertSelectField
        label="生效时段"
        :options="sessions"
        :selected="draft.activeSession"
        @select="draft.activeSession = $event"
      />
      <template v-if="draft.activeSession === '自定义时段'">
        <div class="price-alert__fields">
          <BaseField label="开始时间" hint="按交易所时区" v-slot="{ controlAttrs }">
            <BaseInput v-bind="controlAttrs" v-model="draft.start" type="time" />
          </BaseField>
          <BaseField label="结束时间" v-slot="{ controlAttrs }">
            <BaseInput v-bind="controlAttrs" v-model="draft.end" type="time" />
          </BaseField>
        </div>
        <AlertSelectField
          label="星期"
          multiple
          :options="weekdays"
          :selected="draft.weekdays"
          @select="toggle('weekdays', $event)"
        />
      </template>
      <AlertSelectField
        label="结束"
        :options="expirationOptions"
        :selected="draft.expires"
        @select="draft.expires = $event"
      />
      <div v-if="draft.expires === 'date'" class="price-alert__expiration">
        <BaseField label="结束时间" v-slot="{ controlAttrs }">
          <BaseDateTimeInput
            v-bind="controlAttrs"
            v-model="draft.expiresAt"
            step="any"
            :min="expirationMin"
          />
        </BaseField>
        <div class="price-alert__presets">
          <BaseButton
            v-for="preset in expirationPresets"
            :key="preset.days"
            size="xs"
            variant="link"
            @click="setExpiration(preset.days)"
          >
            {{ preset.label }}
          </BaseButton>
        </div>
      </div>
      <AlertSelectField
        label="推送至"
        multiple
        :options="channels"
        :selected="draft.channels"
        @select="toggle('channels', $event)"
      />
      <AlertMessageField
        v-model="draft.message"
        :placeholders="placeholders"
        :preview="preview"
      />
    </div>

    <template #footer-end>
      <BaseButton variant="link" size="sm" @click="emit('close')">取消</BaseButton>
      <BaseButton variant="link" size="sm" @click="save">{{ editing ? '保存' : '创建' }}</BaseButton>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
  import type {
    AlertScriptDefinition,
    AlertService,
  } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseDateTimeInput from '@vue-src/components/common/form/BaseDateTimeInput.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import {
    type AlertPreviewBar,
    type PriceAlertTarget,
    usePriceAlertForm,
  } from '@vue-src/composables/alerts/usePriceAlertForm.js'
  import { useToast } from '@vue-src/composables/toast/useToast.js'
  import AlertMessageField from './AlertMessageField.vue'
  import AlertSelectField from './AlertSelectField.vue'

  const props = defineProps<{
    alerts: AlertService
    script: AlertScriptDefinition
    target: PriceAlertTarget
    /** 图表末根 K 线；没有行情时预览为空。 */
    sample?: AlertPreviewBar
  }>()
  const emit = defineEmits<{ close: [] }>()
  const toast = useToast()
  const editing = props.target.mode === 'edit'
  const {
    draft,
    name,
    conditions,
    sessions,
    periodOptions,
    frequencies,
    weekdays,
    channels,
    placeholders,
    preview,
    expirationMin,
    expirationPresets,
    setExpiration,
    input,
    selectCondition,
    selectFrequency,
    toggle,
    submit,
  } = usePriceAlertForm(props.alerts, props.script, props.target, { sample: props.sample })

  const expirationOptions = [
    { id: 'never', label: '永不' },
    { id: 'date', label: '指定时间' },
  ]

  /** 校验失败保留表单并投递原因，成功后关闭弹窗。 */
  function save(): void {
    try {
      submit()
      emit('close')
    } catch (cause) {
      toast.show({
        message: cause instanceof Error ? cause.message : String(cause),
        tone: 'danger',
      })
    }
  }
</script>

<style scoped>
  /* 字段纵向间隔与并排两列；内边距与滚动由弹窗正文统一提供。 */
  .price-alert {
    display: grid;
    gap: var(--klc-space-16);
  }

  .price-alert__fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--klc-space-12);
  }

  .price-alert__expiration {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
  }

  .price-alert__presets {
    display: flex;
    gap: var(--klc-space-4);
  }
</style>
