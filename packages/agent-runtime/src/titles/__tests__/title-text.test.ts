// 标题文本规则测试：派生截断、生成结果清洗与标题提示词边界。
import { describe, expect, it } from 'vitest'
import {
  createTitleRequest,
  deriveSessionTitle,
  normalizeGeneratedTitle,
  sessionTitleText,
} from '../impl/title-text.js'

describe('session title text', () => {
  it.each([
    { name: '取首个非空行', prompt: '\n  summarize   BTC trend \nsecond line', expected: 'summarize BTC trend' },
    { name: '纯空白没有派生标题', prompt: ' \n\t ', expected: undefined },
    {
      name: '超过 40 个码点追加省略号',
      prompt: '一'.repeat(50),
      expected: `${'一'.repeat(39)}…`,
    },
  ])('deriveSessionTitle $name', ({ prompt, expected }) => {
    expect(deriveSessionTitle(prompt)).toBe(expected)
  })

  it.each([
    { name: '去除成对引号', raw: '"Bitcoin trend"', expected: 'Bitcoin trend' },
    { name: '去除标题前缀', raw: 'Title: Bitcoin trend', expected: 'Bitcoin trend' },
    { name: '只取首个非空行', raw: '\n**trend**\nignored', expected: '**trend**' },
    { name: '空输出无效', raw: ' \n ', expected: undefined },
    { name: '只有引号无效', raw: '""', expected: undefined },
  ])('normalizeGeneratedTitle $name', ({ raw, expected }) => {
    expect(normalizeGeneratedTitle(raw)).toBe(expected)
  })

  it('projects untitled as the default display title and keeps explicit text', () => {
    expect(sessionTitleText({ kind: 'untitled' })).toBe('New session')
    expect(sessionTitleText({ kind: 'auto', text: 'Auto' })).toBe('Auto')
    expect(sessionTitleText({ kind: 'manual', text: 'Manual' })).toBe('Manual')
  })

  it('builds a bounded title request with the first exchange', () => {
    const request = createTitleRequest(`prefix ${'p'.repeat(2_000)}`, 'answer text')
    expect(request.systemPrompt).toContain('Reply with only the title')
    expect(request.userPrompt).toContain('<first_user_message>')
    expect(request.userPrompt).toContain('</first_user_message>')
    expect(request.userPrompt).toContain('<first_assistant_reply>')
    expect(request.userPrompt).toContain('</first_assistant_reply>')
    expect(request.userPrompt).toContain('answer text')
    expect(request.userPrompt.length).toBeLessThan(4_000)
  })
})
