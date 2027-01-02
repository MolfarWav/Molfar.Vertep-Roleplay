// A proposal laid over what is in force: what would be stored, what the screen previews and the rows "before, after"
// (#630). Taken once, when the proposal arrives, so the comparison stays true while it is looked over. Pure.
import { capsOf, type LookContext } from './capabilities'
import { chatAfter, chatToFlat, diffOf, draftInForce, layoutAfter, layoutToFlat, themeAfter, type DiffRow, type Flat, type ThemeDraft } from './apply'
import { contrastOf, fixContrast, type ContrastRow } from './contrast'
import type { ChatLook, LookColors, LookProposal, LookTokenId } from './ops'
import type { Arrangement } from '@/lib/layout-state'
import { colorsInForce } from './palette'
import { validateLook } from './validate'
import type { ThemePreset } from '@/lib/types'

/** One line of the list. `what` is the id behind the name: a token, a size, a block. */
export type ReviewRow =
  | { kind: 'color'; what: LookTokenId; before?: string; after?: string; contrast?: ContrastRow }
  | { kind: 'size'; what: string; before: number; after: number }
  | { kind: 'font'; before: string; after: string }
  | { kind: 'hidden' | 'folded'; what: string; after: boolean }
  | { kind: 'order'; after: string[] }

export interface Review {
  proposal: LookProposal
  /** what keeping it writes, in the flat form of its place ([] = nothing would change) */
  diff: DiffRow[]
  rows: ReviewRow[]
  /** the values the comparison was made with */
  before: Flat
  chat?: ChatLook | null
  layout?: Arrangement
  theme?: ThemeDraft
  /** the user's own colour that lay over every theme and is switched off by this one */
  ownOff: LookTokenId[]
  weak: boolean
}

export function reviewOf(c: LookContext, raw: unknown, themes: ThemePreset[]): Review | null {
  const scope = (raw as LookProposal | null)?.scope
  const v = validateLook(raw, scope ? capsOf(c, scope) : null)
  if (!v.ok) return null
  const proposal = v.proposal
  const app = colorsInForce(c.theme.colors, c.settings)
  const colorRows = (before: LookColors, after: LookColors): ReviewRow[] => {
    const contrast = new Map(contrastOf(before, after).map((r) => [r.text, r]))
    const changed = (Object.keys({ ...before, ...after }) as LookTokenId[]).filter((id) => before[id] !== after[id] || (contrast.has(id) && !contrast.get(id)!.ok))
    return changed.map((id) => ({ kind: 'color', what: id, before: before[id], after: after[id], contrast: contrast.get(id) }))
  }
  const weakIn = (rows: ReviewRow[]) => rows.some((r) => r.kind === 'color' && r.contrast && !r.contrast.ok)

  if (proposal.scope === 'chat') {
    const was = c.chat!.look
    const look = chatAfter(was, proposal)
    const before = chatToFlat(was)
    const diff = diffOf(before, chatToFlat(look))
    const s = c.settings
    const rows: ReviewRow[] = [
      ...colorRows({ ...app, ...was?.colors }, { ...app, ...look?.colors }),
      ...diff.flatMap((d): ReviewRow[] => {
        const [part, what] = d.key.split(/\.(.*)/s) as [string, string]
        if (part === 'size') {
          const own = s[what as 'fontScale']
          const [a, b] = [Number(d.before ?? own), Number(d.after ?? own)]
          return a === b ? [] : [{ kind: 'size', what, before: a, after: b }]
        }
        if (part === 'font') return (d.before ?? s.proseFont) === (d.after ?? s.proseFont) ? [] : [{ kind: 'font', before: String(d.before ?? s.proseFont), after: String(d.after ?? s.proseFont) }]
        return part === 'hidden' ? [{ kind: 'hidden', what, after: d.after === true }] : []
      }),
    ]
    return { proposal, diff: rows.length ? diff : [], rows, before, chat: look, ownOff: [], weak: weakIn(rows) }
  }
  if (proposal.scope === 'layout') {
    const { state, ids } = c.layout!
    const layout = layoutAfter(state, ids, proposal)
    const before = layoutToFlat(state, ids)
    const diff = diffOf(before, layoutToFlat(layout, ids))
    const rows = diff.map((d): ReviewRow => (d.key === 'order' ? { kind: 'order', after: String(d.after).split('|') }
      : { kind: d.key.startsWith('hidden.') ? 'hidden' : 'folded', what: d.key.slice(7), after: d.after === true }))
    return { proposal, diff, rows, before, layout, ownOff: [], weak: false }
  }
  const { activeThemeId, quoteColor, italicsColor } = c.settings
  const theme = themeAfter(c.theme.colors, c.settings, themes, proposal)
  const rows = colorRows(app, draftInForce(theme))
  const ownOff = ([['quotes', quoteColor, theme.own.quoteColor], ['italics', italicsColor, theme.own.italicsColor]] as const).filter(([, a, b]) => a && !b).map(([id]) => id)
  return { proposal, diff: [], rows, before: { activeThemeId, quoteColor, italicsColor }, theme, ownOff, weak: weakIn(rows) }
}

/** The same proposal with every weak text colour made readable. */
export function readable(c: LookContext, r: Review, themes: ThemePreset[]): LookProposal {
  const app = colorsInForce(c.theme.colors, c.settings)
  const was = c.chat?.look
  return r.proposal.scope === 'chat'
    ? fixContrast(r.proposal, { ...app, ...was?.colors }, (p) => ({ ...app, ...chatAfter(was, p)?.colors }))
    : fixContrast(r.proposal, app, (p) => draftInForce(themeAfter(c.theme.colors, c.settings, themes, p)))
}
