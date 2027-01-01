// What the window offers without a model (#630): ready proposals made from what is on the screen, and the answer to a
// bare "remove this". They go through the same validator as a model's answer. Pure.
import { contrastRatio, hexLuminance, legibleFill } from '@/lib/utils'
import { LK_SIZES } from './pack.js'
import type { LookCaps, LookProposal, LookScope } from './ops'

export type ExampleId = 'warmer' | 'larger' | 'quests' | 'dashboard' | 'forest'
export interface LookExample { id: ExampleId; scope: LookScope; proposal: LookProposal }

/** An amber that reads on this page colour. */
function warm(on: string): string {
  const tone = hexLuminance(on) < 0.5 ? '#e0b36a' : '#8a4b12'
  return contrastRatio(tone, on) >= 4.5 ? tone : legibleFill(tone, on)
}

const FOREST: LookProposal = {
  version: 1, scope: 'newTheme', name: 'Dark forest', changes: ([
    ['chatBg', '#0c120e'], ['uiBg', '#121a15'], ['charTint', '#121a15'], ['userTint', '#1a251d'], ['borders', '#2c3c31'], ['mainText', '#e3e9dd'],
    ['italics', '#9fb3a0'], ['quotes', '#cdb06f'], ['accent', '#7fae63'], ['cta', '#8fc97a'],
  ] as const).map(([token, value]) => ({ op: 'setColor', token, value })),
}

const size = (caps: LookCaps, id: keyof typeof LK_SIZES, by: number) => ({ op: 'setSize' as const, size: id, value: Math.min(LK_SIZES[id].max, (caps.sizes[id] ?? LK_SIZES[id].min) + by) })

/** The ready examples for the places this window has; `caps` by place. One that would change nothing is left out. */
export function examplesFor(caps: Partial<Record<LookScope, LookCaps>>, chatBg: string): LookExample[] {
  const out: LookExample[] = []
  const talk = caps.chat ?? caps.newTheme
  if (talk && talk.colors.quotes !== warm(chatBg)) {
    out.push({ id: 'warmer', scope: talk.scope, proposal: { version: 1, scope: talk.scope, changes: [{ op: 'setColor', token: 'quotes', value: warm(chatBg) }] } })
  }
  const chat = caps.chat
  if (chat && (chat.sizes.fontScale ?? 0) < LK_SIZES.fontScale.max) {
    out.push({ id: 'larger', scope: 'chat', proposal: { version: 1, scope: 'chat', changes: [size(chat, 'fontScale', 15), size(chat, 'lineSpacing', 16), size(chat, 'paragraphSpacing', 4)] } })
  }
  const shown = (id: string) => chat?.blocks.some((b) => b.id === id && !b.hidden)
  const put = shown('strip-quests') ? 'strip-quests' : shown('dashboard') ? 'dashboard' : ''
  if (put) out.push({ id: put === 'dashboard' ? 'dashboard' : 'quests', scope: 'chat', proposal: { version: 1, scope: 'chat', changes: [{ op: 'hide', block: put }] } })
  if (caps.newTheme) out.push({ id: 'forest', scope: 'newTheme', proposal: FOREST })
  return out
}

/** "Remove this", "сховай це": a wish to hide with no word about what. It gets a question, not a guess, and no model call. */
export function isBareHide(request: string): boolean {
  const s = request.trim().toLowerCase().replace(/[.!?…\s]+$/u, '').replace(/^(please|будь ласка,?|будьласка,?)\s+/u, '').replace(/\s*,?\s*(please|будь ласка)$/u, '')
  return /^(remove|hide|delete|get rid of|take away|прибери|приховай|сховай|видали|забери|убери)(\s+(this|it|that|these|this one|this block|this part|це|цей блок|цю частину|оце|його|її))?$/u.test(s)
}
