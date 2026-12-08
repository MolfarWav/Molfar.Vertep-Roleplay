/** Why a Library call failed, in words the reader can act on (Molfar.Vertep#588). */
import { describe, expect, it } from 'bun:test'
// @ts-expect-error plain JS plugin
import { badReply } from '../plugins/litopys/plugin.js'

describe('badReply', () => {
  it('keeps the provider error', () => {
    expect(badReply({ error: '429 busy', usage: { output: 0 } }, 2000)).toBe('429 busy')
  })

  it('names thinking when it took the limit, as in the report', () => {
    const why = badReply({ text: '{"chapter":{"text":"cut', usage: { output: 1996, reasoning: 1916 } }, 2000)
    expect(why).toContain('1916 of 1996')
    expect(why).toContain('thinks less')
  })

  it('names a plain cut at the limit', () => {
    expect(badReply({ text: '{"a":', usage: { output: 1500 } }, 1500)).toContain('cut at the token limit (1500 tokens)')
  })

  it('stays general for a short unusable answer', () => {
    expect(badReply({ text: 'no', usage: { output: 3, reasoning: 2 } }, 1500)).toBe('empty or invalid reply')
    expect(badReply(undefined, 1500)).toBe('empty or invalid reply')
  })
})
