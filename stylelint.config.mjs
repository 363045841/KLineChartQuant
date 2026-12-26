/**
 * UI 样式门禁（ADR 0004 + 交互审计 P0-5）。
 *
 * 只检查 packages/vue/src。已有违规记录在 stylelint-suppressions.json，
 * CI 只在新增违规时失败；修复后运行 `pnpm lint:ui:prune` 收紧基线。
 */
export default {
  plugins: ['./scripts/lint/stylelint-plugin-klc.mjs'],
  overrides: [
    {
      files: ['**/*.vue'],
      customSyntax: 'postcss-html',
    },
    {
      files: ['packages/vue/src/features/agent/**/*.{vue,css}'],
      rules: {
        'selector-disallowed-list': [
          [
            '/\\bbutton:hover/',
            '/\\.base-(?:button|icon-button)[^,{]*:hover/',
            '/\\.control-button[^,{]*:hover/',
          ],
          {
            message:
              'Agent 面板按钮状态由按钮原语和 data-hover-feedback 契约管理，不在 feature 样式中写按钮 :hover',
          },
        ],
      },
    },
    {
      files: [
        'packages/vue/src/components/settings/**/*.{vue,css}',
        'packages/vue/src/components/common/settings-item.css',
        'packages/vue/src/components/common/form/BaseField.vue',
        'packages/vue/src/components/market/**/*.{vue,css}',
        'packages/vue/src/components/shortcut/settings/**/*.{vue,css}',
        'packages/vue/src/components/theme/**/*.{vue,css}',
        'packages/vue/src/components/color/impl/ColorPresetPanel.vue',
        'packages/vue/src/features/agent/components/provider/**/*.{vue,css}',
        'packages/vue/src/features/agent/components/web-search-provider/**/*.{vue,css}',
        'packages/vue/src/features/agent/components/AgentSettingsPage.vue',
        'packages/vue/src/features/agent/components/AgentToolsPage.vue',
      ],
      rules: {
        'klc/settings-no-raw-size': true,
        'klc/settings-no-var-fallback': true,
        'klc/settings-no-legacy-token': true,
        'no-duplicate-selectors': true,
        'declaration-block-no-duplicate-properties': true,
        'declaration-block-no-shorthand-property-overrides': true,
        'declaration-block-no-redundant-longhand-properties': true,
      },
    },
  ],
  rules: {
    // 文本域：拖拽手柄是过时交互，用 BaseTextarea（field-sizing: content）。
    'declaration-property-value-disallowed-list': [
      {
        resize: ['/^(both|vertical|horizontal|block|inline)$/'],
        transition: ['/\\ball\\b/'],
      },
      {
        message: (property) =>
          property === 'resize'
            ? 'Textarea resize handle: use BaseTextarea (field-sizing: content, resize: none)'
            : 'Avoid "transition: all": list the animated properties (transform, opacity)',
      },
    ],
    // 原始颜色 / 刻度外长度 / z-index：var(--token, 回退值) 中的回退值不计入。
    'klc/no-raw-color': true,
    'klc/no-raw-font-family': true,
    'klc/no-raw-font-weight': true,
    'klc/no-raw-length': true,
    'klc/no-raw-z-index': true,
  },
}
