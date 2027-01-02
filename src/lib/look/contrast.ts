// Can the text be read? The pairs a proposal touches, measured with the colours that would be in force (#630). Pure.
import { contrastRatio, legibleFill } from '@/lib/utils'
import type { LookColors, LookProposal, LookTokenId } from './ops'

/** WCAG AA for text of the size chat prose has; headings are larger. */
const PAIRS: { text: LookTokenId; on: LookTokenId; min: number }[] = [
  { text: 'mainText', on: 'chatBg', min: 4.5 },
  { text: 'mainText', on: 'uiBg', min: 4.5 },
  { text: 'mainText', on: 'userTint', min: 4.5 },
  { text: 'quotes', on: 'chatBg', min: 4.5 },
  { text: 'italics', on: 'chatBg', min: 4.5 },
  { text: 'heading1', on: 'chatBg', min: 3 },
  { text: 'heading2', on: 'chatBg', min: 3 },
  { text: 'heading3', on: 'chatBg', min: 3 },
]

export interface ContrastRow { text: LookTokenId; on: LookTokenId; ratio: number; min: number; ok: boolean; /** already as weak before the change */ before: boolean }

/** The pairs where a colour changed, the worst ratio per text colour. `before` and `after` are colours in force. */
export function contrastOf(before: LookColors, after: LookColors): ContrastRow[] {
  const rows = new Map<LookTokenId, ContrastRow>()
  for (const { text, on, min } of PAIRS) {
    const fg = after[text]
    const bg = after[on]
    if (!fg || !bg || (fg === before[text] && bg === before[on])) continue
    const ratio = contrastRatio(fg, bg)
    const was = before[text] && before[on] ? contrastRatio(before[text]!, before[on]!) : ratio
    const row = { text, on, ratio, min, ok: ratio >= min, before: was < min }
    const have = rows.get(text)
    if (!have || ratio / min < have.ratio / have.min) rows.set(text, row)
  }
  return [...rows.values()]
}

/** The proposal with every weak text colour moved away from its background until it reads; the backgrounds stay. */
export function fixContrast(proposal: LookProposal, before: LookColors, colorsAfter: (p: LookProposal) => LookColors): LookProposal {
  let next = proposal
  // one text colour may stand on three backgrounds: fixing the worst can leave the next one
  for (let i = 0; i < PAIRS.length; i++) {
    const after = colorsAfter(next)
    const weak = contrastOf(before, after).find((r) => !r.ok)
    if (!weak) break
    const value = legibleFill(after[weak.text]!, after[weak.on]!, weak.min)
    if (value === after[weak.text]) break
    next = { ...next, changes: [...next.changes.filter((c) => !(c.op === 'setColor' && c.token === weak.text)), { op: 'setColor', token: weak.text, value }] }
  }
  return next
}
