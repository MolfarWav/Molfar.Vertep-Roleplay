// From an accepted list of changes to what is stored, and back (#630). Every place a change is kept in (a chat's look,
// a layout on this device, the theme choice) is read as a flat table of values, so one diff, one "apply only what was
// accepted" and one undo serve them all. Pure: nothing here reads or writes storage.
import { layoutOrder, type Arrangement } from '@/lib/layout-state'
import type { ThemePreset } from '@/lib/types'
import { cleanChatLook } from './validate'
import type { ChatLook, LookColors, LookProposal, LookTokenId } from './ops'
import { colorsInForce, type OwnColors } from './palette'

export type Flat = Record<string, string | number | true | undefined>
export interface DiffRow { key: string; before: Flat[string]; after: Flat[string] }

export function diffOf(before: Flat, after: Flat): DiffRow[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => before[key] !== after[key]).map((key) => ({ key, before: before[key], after: after[key] }))
}

/** The accepted rows on top of what is there now. A row whose place was changed by hand since the preview is left alone. */
export function applyDiff(now: Flat, diff: DiffRow[]): { next: Flat; done: DiffRow[]; skipped: DiffRow[] } {
  const next = { ...now }
  const done: DiffRow[] = []
  const skipped: DiffRow[] = []
  for (const row of diff) {
    if (now[row.key] !== row.before) { if (now[row.key] !== row.after) skipped.push(row); continue }
    if (row.after === undefined) delete next[row.key]
    else next[row.key] = row.after
    done.push(row)
  }
  return { next, done, skipped }
}

/** The same rows the other way: only what was accepted goes back, and only where it still stands. */
export const undoDiff = (now: Flat, done: DiffRow[]) => applyDiff(now, done.map((r) => ({ key: r.key, before: r.after, after: r.before })))

// ---------- one chat ----------

export function chatToFlat(look: ChatLook | null | undefined): Flat {
  const out: Flat = {}
  for (const [id, v] of Object.entries(look?.colors ?? {})) out['color.' + id] = v
  for (const [id, v] of Object.entries(look?.sizes ?? {})) out['size.' + id] = v
  if (look?.font) out.font = look.font
  for (const id of look?.hidden ?? []) out['hidden.' + id] = true
  return out
}

export function flatToChat(flat: Flat): ChatLook | null {
  const part = (prefix: string) => Object.fromEntries(Object.entries(flat).filter(([k, v]) => k.startsWith(prefix) && v !== undefined).map(([k, v]) => [k.slice(prefix.length), v]))
  return cleanChatLook({ colors: part('color.'), sizes: part('size.'), font: flat.font, hidden: Object.keys(part('hidden.')) })
}

export function chatAfter(look: ChatLook | null | undefined, proposal: LookProposal): ChatLook | null {
  const flat = chatToFlat(look)
  for (const c of proposal.changes) {
    if (c.op === 'setColor') flat['color.' + c.token] = c.value
    else if (c.op === 'setSize') flat['size.' + c.size] = c.value
    else if (c.op === 'setFont') flat.font = c.font
    else if (c.op === 'hide') flat['hidden.' + c.block] = true
    else if (c.op === 'show') delete flat['hidden.' + c.block]
  }
  return flatToChat(flat)
}

// ---------- a layout on this device ----------

/** `ids` are the blocks the place has now: an order is kept as those of them in their places. */
export function layoutToFlat(a: Arrangement, ids: string[]): Flat {
  const out: Flat = { order: layoutOrder(a, ids).join('|') }
  for (const id of a.folded) out['folded.' + id] = true
  for (const id of a.hidden ?? []) out['hidden.' + id] = true
  return out
}

/** The arrangement with the flat values laid over it; pins, sizes and free places stay. */
export function flatToLayout(base: Arrangement, flat: Flat, ids: string[]): Arrangement {
  const marked = (prefix: string) => Object.keys(flat).filter((k) => k.startsWith(prefix) && flat[k] === true).map((k) => k.slice(prefix.length))
  const order = String(flat.order ?? '').split('|').filter(Boolean)
  const hidden = marked('hidden.')
  const folded = marked('folded.')
  const { hidden: _old, ...rest } = base
  return {
    ...rest,
    order: order.join('|') === layoutOrder(base, ids).join('|') ? base.order : [...order, ...base.order.filter((id) => !order.includes(id))],
    folded,
    // a folded block keeps its header in reach, as the fold button does
    accordions: [...new Set([...base.accordions, ...folded.filter((id) => !base.folded.includes(id))])],
    ...(hidden.length ? { hidden } : {}),
  }
}

export function layoutAfter(a: Arrangement, ids: string[], proposal: LookProposal): Arrangement {
  const flat = layoutToFlat(a, ids)
  for (const c of proposal.changes) {
    if (c.op === 'hide') flat['hidden.' + c.block] = true
    else if (c.op === 'show') delete flat['hidden.' + c.block]
    else if (c.op === 'fold') flat['folded.' + c.block] = true
    else if (c.op === 'unfold') delete flat['folded.' + c.block]
    else if (c.op === 'order') flat.order = [...c.blocks, ...String(flat.order).split('|').filter((id) => id && !c.blocks.includes(id))].join('|')
  }
  // pinned blocks stay first whatever the order says: read it back the way the screen will
  const next = flatToLayout(a, flat, ids)
  return next
}

// ---------- a new theme ----------

const OWN: Partial<Record<LookTokenId, keyof OwnColors>> = { quotes: 'quoteColor', italics: 'italicsColor' }

export interface ThemeDraft { colors: ThemePreset['colors']; /** the user's own colours that would hide a colour of the draft: '' = switched off */ own: OwnColors }

/**
 * The colours of a new theme: the current ones (or a base's) with the changes on top. The user's own dialogue and narration
 * colours lie over every theme, so one that the draft sets is switched off with it, or nobody would see the change.
 */
export function themeAfter(current: ThemePreset['colors'], own: OwnColors, themes: ThemePreset[], proposal: LookProposal): ThemeDraft {
  const base = proposal.changes.find((c) => c.op === 'setBase')
  const start = base?.op === 'setBase' ? themes.find((t) => t.id === base.theme)?.colors : undefined
  const colors = { ...(start ?? current) }
  const nextOwn = { ...own }
  for (const c of proposal.changes) {
    if (c.op !== 'setColor') continue
    colors[c.token] = c.value
    const mine = OWN[c.token]
    if (mine) nextOwn[mine] = ''
  }
  return { colors, own: nextOwn }
}

export const draftInForce = (d: ThemeDraft): LookColors => colorsInForce(d.colors, d.own)

/** A theme of the user's own, under an id and a name no other theme has. */
export function newThemeOf(draft: ThemeDraft, name: string, themes: ThemePreset[], id: string): ThemePreset {
  const taken = new Set(themes.map((t) => t.name.trim().toLowerCase()))
  const base = name.trim().slice(0, 40)
  let free = base
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${base} ${n}`
  const ids = new Set(themes.map((t) => t.id))
  let freeId = id
  for (let n = 2; ids.has(freeId); n++) freeId = `${id}_${n}`
  return { id: freeId, name: free, builtin: false, colors: draft.colors }
}
