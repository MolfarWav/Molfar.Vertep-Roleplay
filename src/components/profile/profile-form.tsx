import { createContext, useContext, useId, useState, type ComponentType, type ReactNode } from 'react'
import {
  Brain,
  CaretDown,
  Check,
  CircleNotch,
  Fire,
  HandWaving,
  Heart,
  HeartBreak,
  House,
  IdentificationCard,
  Image as ImageIcon,
  Lightbulb,
  MagicWand,
  NotePencil,
  PersonSimple,
  Plus,
  Target,
  Trash,
  UsersThree,
  X,
} from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { FieldDescription } from '@/components/ui/field'
import { useT } from '@/hooks/use-t'
import { t as tNow, type MsgKey } from '@/lib/i18n'
import { ListsAreNotes, SummaryBlock, SummaryContext, type SummaryControls } from '@/components/profile/profile-summary'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import {
  APPEARANCE,
  skippedFields,
  summaryHolds,
  summaryOn,
  BACKGROUND,
  BEHAVIORS,
  CIRCLES,
  CLOSENESS,
  COGNITION,
  GOALS,
  LISTS,
  RETIRED,
  RETIRED_HINTS,
  SECTION_FIELDS,
  SEXUALITY,
  compileProfile,
  emptyFields,
  sectionOn,
  type Profile,
  type SectionId,
} from '@/lib/profile'
import { TabBlocks, type TabBlock } from '@/components/ui/tab-blocks'
import type { LayoutMode } from '@/components/ui/layout-grid'

// The profile's field form, shared by the character Profile tab and the persona
// editor. Every field helper lives at MODULE level: one defined inside a render
// would be a new component type each time, and each keystroke would remount the
// input and lose focus.

export type SectionKey = keyof typeof SECTION_FIELDS
/** `intimacy` is one card of the form over two sections, Closeness and Sexuality (a persona has the second alone). */
type FormId = 'identity' | SectionId | 'intimacy' | 'notes'
type IntimacyPart = 'closeness' | 'sexuality'
const INTIMACY_PARTS: readonly IntimacyPart[] = ['closeness', 'sexuality']
type Mode = 'character' | 'persona'
export interface FillControl {
  busy: boolean
  run: (section?: SectionKey) => void
  /** "Read from picture" in the Appearance header: opens the caller's dialog */
  readPicture?: { busy: boolean; open: () => void }
}

const MAX_ITEMS = 12
const MAX_ITEM_LEN = 120

const ACCENTS = {
  sky: { border: 'border-l-sky-500', chip: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', ring: 'border-sky-500 text-sky-600 dark:text-sky-400' },
  pink: { border: 'border-l-pink-500', chip: 'bg-pink-500/15 text-pink-600 dark:text-pink-400', ring: 'border-pink-500 text-pink-600 dark:text-pink-400' },
  violet: { border: 'border-l-violet-500', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-400', ring: 'border-violet-500 text-violet-600 dark:text-violet-400' },
  amber: { border: 'border-l-amber-500', chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', ring: 'border-amber-500 text-amber-600 dark:text-amber-400' },
  emerald: { border: 'border-l-emerald-500', chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', ring: 'border-emerald-500 text-emerald-600 dark:text-emerald-400' },
  orange: { border: 'border-l-orange-500', chip: 'bg-orange-500/15 text-orange-600 dark:text-orange-400', ring: 'border-orange-500 text-orange-600 dark:text-orange-400' },
  teal: { border: 'border-l-teal-500', chip: 'bg-teal-500/15 text-teal-600 dark:text-teal-400', ring: 'border-teal-500 text-teal-600 dark:text-teal-400' },
  red: { border: 'border-l-red-500', chip: 'bg-red-500/15 text-red-600 dark:text-red-400', ring: 'border-red-500 text-red-600 dark:text-red-400' },
  rose: { border: 'border-l-rose-500', chip: 'bg-rose-500/15 text-rose-600 dark:text-rose-400', ring: 'border-rose-500 text-rose-600 dark:text-rose-400' },
  fuchsia: { border: 'border-l-fuchsia-500', chip: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400', ring: 'border-fuchsia-500 text-fuchsia-600 dark:text-fuchsia-400' },
  cyan: { border: 'border-l-cyan-500', chip: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400', ring: 'border-cyan-500 text-cyan-600 dark:text-cyan-400' },
  slate: { border: 'border-l-slate-500', chip: 'bg-slate-500/15 text-slate-600 dark:text-slate-400', ring: 'border-slate-500 text-slate-600 dark:text-slate-400' },
} as const

type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>
interface SectionMeta { id: FormId; titleKey: MsgKey; Icon: IconType; accent: keyof typeof ACCENTS; switchable: boolean; hintKey?: MsgKey }

const SECTIONS: readonly SectionMeta[] = [
  { id: 'identity', titleKey: 'u.profileForm.identity', Icon: IdentificationCard, accent: 'sky', switchable: false },
  { id: 'appearance', titleKey: 'u.profileForm.appearance', Icon: PersonSimple, accent: 'pink', switchable: true },
  { id: 'personality', titleKey: 'u.profileForm.personality', Icon: Brain, accent: 'violet', switchable: true },
  { id: 'cognition', titleKey: 'u.profileForm.cognition', Icon: Lightbulb, accent: 'cyan', switchable: true, hintKey: 'u.profileForm.cognitionHint' },
  { id: 'behaviors', titleKey: 'u.profileForm.behaviors', Icon: HandWaving, accent: 'amber', switchable: true },
  { id: 'goals', titleKey: 'u.profileForm.goals', Icon: Target, accent: 'emerald', switchable: true },
  { id: 'background', titleKey: 'u.profileForm.background', Icon: House, accent: 'orange', switchable: true },
  { id: 'circles', titleKey: 'u.profileForm.circles', Icon: UsersThree, accent: 'teal', switchable: true },
  { id: 'trauma', titleKey: 'u.profileForm.trauma', Icon: HeartBreak, accent: 'red', switchable: true },
  { id: 'relationships', titleKey: 'u.profileForm.relationships', Icon: Heart, accent: 'rose', switchable: true },
  { id: 'intimacy', titleKey: 'u.profileForm.intimacy', Icon: Fire, accent: 'fuchsia', switchable: false, hintKey: 'u.profileForm.intimacyHint' },
  { id: 'sexuality', titleKey: 'u.profileForm.sexuality', Icon: Fire, accent: 'fuchsia', switchable: true, hintKey: 'u.profileForm.sexualityHint' },
  { id: 'notes', titleKey: 'u.profileForm.notes', Icon: NotePencil, accent: 'slate', switchable: false, hintKey: 'u.profileForm.hintNotes' as const },
]

/** A field's name on the screen. The names in `lib/profile.ts` are what the model reads, so they stay as they are. */
export const fieldName = (key: string, field: string): string => tNow(`pf.${key}.${field}` as MsgKey)
const IDENTITY_ROWS = ['title', 'first', 'family', 'occupation', 'age', 'birthday', 'gender', 'pronouns'].map((k) => [k, k] as const)
const ROWS: Record<string, readonly (readonly [string, string])[]> = {
  appearance: APPEARANCE, lists: LISTS, cognition: COGNITION, behaviors: BEHAVIORS, goals: GOALS, background: [...BACKGROUND, ...CIRCLES], closeness: CLOSENESS, sexuality: SEXUALITY,
}
const CIRCLE_KEYS = new Set(['affiliations', ...CIRCLES.map(([k]) => k)])

/** "Section · Field" for a profile key and field id. */
export function fieldLabel(key: string, field: string): string {
  const id = key === 'background' && CIRCLE_KEYS.has(field) ? 'circles' : key === 'lists' ? 'personality' : key
  const section = key === 'closeness' ? 'u.profileForm.closeness' : SECTIONS.find((s) => s.id === id)?.titleKey
  return `${section ? tNow(section) : key} · ${fieldName(key, field)}`
}
const LONG = new Set(['marks', 'attire', 'other', 'summary', 'coping', 'boundaries', 'notes', ...COGNITION.map(([k]) => k), ...CLOSENESS.map(([k]) => k), ...BEHAVIORS.map(([k]) => k), ...GOALS.map(([k]) => k)])
const SUGGEST: Record<string, string[]> = {
  orientation: ['Heterosexual', 'Homosexual', 'Bisexual', 'Pansexual', 'Asexual'],
  romantic: ['Heteroromantic', 'Homoromantic', 'Biromantic', 'Panromantic', 'Demiromantic', 'Aromantic'],
  relationshipStyle: ['Monogamous', 'Polyamorous', 'Open'],
  libido: ['Low', 'Average', 'High'],
  position: ['Dominant', 'Submissive', 'Switch'],
  experience: ['None', 'Little', 'Some experience', 'Experienced'],
}
const PLACEHOLDER: Record<string, MsgKey> = {
  measurements: 'pf.ph.measurements',
  touch: 'pf.ph.touch',
  affection: 'pf.ph.affection',
  lettingIn: 'pf.ph.lettingIn',
  treasures: 'pf.ph.treasures',
  afterwards: 'pf.ph.afterwards',
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const bagOf = (p: Profile, key: string): Record<string, unknown> => (isObj(p[key]) ? (p[key] as Record<string, unknown>) : {})
const isFilled = (v: unknown): boolean => (Array.isArray(v) ? v.some((x) => typeof x === 'string' && x.trim()) : typeof v === 'string' && v.trim() !== '')
const tok = (text: string) => `${formatTokens(estimateTokens(text))} tok`

/** The text one section adds (both halves), for its token badge. */
function sectionText(p: Profile, id: FormId): string {
  const pick = (keys: Set<string>): NonNullable<Profile['background']> => Object.fromEntries(Object.entries(p.background ?? {}).filter(([k]) => keys.has(k)))
  const part: Profile = id === 'identity' ? { identity: p.identity }
    : id === 'notes' ? { notes: p.notes }
    // the Summary alone while it is on; what it holds of other sections is counted here, not there
    : id === 'personality' ? { lists: p.lists, summary: p.summary }
    : id === 'cognition' && summaryHolds(p, 'cognition') ? {}
    : id === 'behaviors' && summaryHolds(p, 'behaviors') ? { behaviors: { speech: p.behaviors?.speech ?? '' } }
    : id === 'background' ? { background: pick(new Set([...BACKGROUND.map(([k]) => k), 'summary'])) }
    : id === 'circles' ? { background: pick(CIRCLE_KEYS) }
    : id === 'intimacy' ? { closeness: p.closeness, sexuality: p.sexuality, intimacy: p.intimacy }
    : { [id]: p[id] }
  const r = compileProfile({ ...part, sections: p.sections })
  return [r.description, r.personality].filter(Boolean).join('\n')
}

/** [filled, total] for a section's counter; null when there is nothing to count. */
function counts(p: Profile, id: FormId, mode: Mode): [number, number] | null {
  if (id === 'relationships') {
    const rows = p.relationships ?? []
    return rows.length ? [rows.filter((r) => r.name.trim()).length, rows.length] : null
  }
  if (id === 'notes') {
    const n = bagOf(p, 'notes')
    return mode === 'persona' ? [isFilled(n.description) ? 1 : 0, 1] : [['description', 'personality'].filter((k) => isFilled(n[k])).length, 2]
  }
  if (id === 'intimacy') return INTIMACY_PARTS.map((x) => counts(p, x, mode)!).reduce<[number, number]>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0])
  const { key, fields } = SECTION_FIELDS[id]
  const bag = bagOf(p, key)
  const skip = skippedFields(p)
  const shown = fields.filter((f) => !skip.has(f) || isFilled(bag[f]))
  return [shown.filter((f) => isFilled(bag[f])).length, shown.length]
}

const fillable = (id: FormId): id is SectionKey => id in SECTION_FIELDS

/** The first few field names of a section, for the folded row ("face, eyes, hair, body"). */
function blurb(id: FormId): string {
  const rows: readonly (readonly [string, string])[] | undefined =
    id === 'identity' ? IDENTITY_ROWS
    : id === 'appearance' ? ROWS.appearance
    : id === 'personality' ? ROWS.lists
    : id === 'cognition' ? ROWS.cognition
    : id === 'behaviors' ? ROWS.behaviors
    : id === 'goals' ? ROWS.goals
    : id === 'background' ? ROWS.background?.filter(([k]) => !CIRCLE_KEYS.has(k))
    : id === 'circles' ? CIRCLES
    : id === 'sexuality' ? ROWS.sexuality
    : id === 'closeness' || id === 'intimacy' ? CLOSENESS
    : undefined
  const key = id === 'personality' ? 'lists' : id === 'circles' ? 'background' : id === 'intimacy' ? 'closeness' : id
  if (rows) return rows.slice(0, 4).map(([field]) => fieldName(key, field).toLowerCase()).join(', ')
  if (id === 'trauma') return ['experiences', 'triggers', 'coping'].map((field) => fieldName(id, field).toLowerCase()).join(', ')
  return id === 'relationships' ? tNow('pf.people') : ''
}

// ── field helpers (module level) ────────────────────────────────────────────

function TextField({ label, value, onChange, placeholder, options }: { label: string; value?: string; onChange: (v: string) => void; placeholder?: string; options?: string[] }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} aria-label={label} value={value ?? ''} placeholder={placeholder} list={options ? `${id}-list` : undefined} onChange={(e) => onChange(e.target.value)} />
      {options && (
        <datalist id={`${id}-list`}>
          {options.map((o) => <option key={o} value={o} />)}
        </datalist>
      )}
    </div>
  )
}

function AreaField({ label, value, onChange, rows = 2, placeholder }: { label: string; value?: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Textarea id={id} aria-label={label} rows={rows} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="text-sm" />
    </div>
  )
}

/** A list as chips: Enter, a comma or leaving the field adds; Backspace in an
 *  empty input removes the last one. At most 12 items of 120 characters. */
function ChipField({ label, value, onChange }: { label: string; value?: string[]; onChange: (v: string[]) => void }) {
  const t = useT()
  const id = useId()
  const [draft, setDraft] = useState('')
  const items = (value ?? []).filter((x) => typeof x === 'string' && x.trim())
  const full = items.length >= MAX_ITEMS
  const add = (raw: string) => {
    const next = [...items]
    for (const part of raw.split(',')) {
      const v = part.trim().slice(0, MAX_ITEM_LEN)
      if (v && !next.includes(v) && next.length < MAX_ITEMS) next.push(v)
    }
    if (next.length !== items.length) onChange(next)
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs">{label}</Label>
        <span className={cn('text-caption tabular-nums text-muted-foreground', full && 'text-amber-600 dark:text-amber-400')}>{items.length}/{MAX_ITEMS}</span>
      </div>
      <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
        {items.map((item, i) => (
          <span key={item} className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-muted py-0.5 pr-0.5 pl-2 text-xs">
            <span className="truncate">{item}</span>
            <button
              type="button"
              aria-label={tNow('pf.removeItem', undefined, { name: item })}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          aria-label={label}
          value={draft}
          disabled={full}
          placeholder={full ? t('u.profileForm.full') : items.length ? '' : t('u.profileForm.typeThenEnter')}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          onChange={(e) => {
            const v = e.target.value
            if (!v.includes(',')) return setDraft(v)
            const cut = v.lastIndexOf(',')
            add(v.slice(0, cut))
            setDraft(v.slice(cut + 1).trimStart())
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(draft)
              setDraft('')
            } else if (e.key === 'Backspace' && !draft && items.length) {
              onChange(items.slice(0, -1))
            }
          }}
          onBlur={() => { add(draft); setDraft('') }}
        />
      </div>
    </div>
  )
}

type Save = (next: Profile) => void

/** A grid of text fields from a [id, label] list: short ones two per row on sm+, long ones full width. */
function RowsGrid({ p, save, pkey, rows }: { p: Profile; save: Save; pkey: string; rows: readonly (readonly [string, string])[] }) {
  const t = useT()
  const bag = bagOf(p, pkey)
  const set = (field: string, v: string) => save({ ...p, [pkey]: { ...bag, [field]: v } })
  // a field that does not apply (measurements on a male character) or is retired hides unless it holds something
  const skip = skippedFields(p)
  return (
    <>
      {rows.filter(([field]) => !skip.has(field) || isFilled(bag[field])).map(([field]) => (
        <div key={field} className={cn('min-w-0', LONG.has(field) && '@md:col-span-2')}>
          {LONG.has(field)
            ? <AreaField label={fieldName(pkey, field)} value={bag[field] as string | undefined} placeholder={PLACEHOLDER[field] && t(PLACEHOLDER[field])} onChange={(v) => set(field, v)} rows={field === 'summary' ? 5 : 2} />
            : <TextField label={fieldName(pkey, field)} value={bag[field] as string | undefined} placeholder={PLACEHOLDER[field] && t(PLACEHOLDER[field])} options={pkey === 'sexuality' ? SUGGEST[field] : undefined} onChange={(v) => set(field, v)} />}
          {RETIRED.has(`${pkey}.${field}`) && RETIRED_HINTS.has(field) && <FieldDescription className="pt-1 text-xs">{t(`pf.retired.${field}` as MsgKey)}</FieldDescription>}
        </div>
      ))}
    </>
  )
}

function Chips({ p, save, pkey, field, label }: { p: Profile; save: Save; pkey: string; field: string; label: string }) {
  const bag = bagOf(p, pkey)
  return (
    <div className="min-w-0 @md:col-span-2">
      <ChipField label={label} value={bag[field] as string[] | undefined} onChange={(v) => save({ ...p, [pkey]: { ...bag, [field]: v } })} />
    </div>
  )
}

/** Opens the card editor's Relations tab (#615), where closeness, feeling and ties between characters are set; null where there is no such tab (a persona). */
const OpenRelations = createContext<(() => void) | null>(null)

function RelationshipsEditor({ p, save }: { p: Profile; save: Save }) {
  const t = useT()
  const openRelations = useContext(OpenRelations)
  const rows = p.relationships ?? []
  // a cleared field leaves the row, so a card never saves `rung: undefined` or an empty `ties`
  const set = (i: number, patch: Partial<(typeof rows)[number]>) =>
    save({
      ...p,
      relationships: rows.map((r, j) => {
        if (j !== i) return r
        const next: Record<string, unknown> = { ...r, ...patch }
        for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k]
        return next as unknown as (typeof rows)[number]
      }),
    })
  return (
    <div className="flex flex-col gap-3">
      {rows.map((rel, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id; the index is their identity
        <div key={i} className="flex min-w-0 flex-col gap-1.5">
          <div className="grid gap-2 @lg:grid-cols-[1fr_1fr_2fr_auto]">
            <Input aria-label={t('u.profileForm.name')} placeholder={t('u.profileForm.name')} value={rel.name} onChange={(e) => set(i, { name: e.target.value })} />
            <Input aria-label={t('u.profileForm.relation')} placeholder={t('u.profileForm.relation')} value={rel.relation} onChange={(e) => set(i, { relation: e.target.value })} />
            <Textarea aria-label={t('u.profileForm.notes')} placeholder={t('u.profileForm.notes')} rows={1} value={rel.notes} onChange={(e) => set(i, { notes: e.target.value })} className="text-sm" />
            <Button variant="ghost" size="sm" aria-label={t('u.profileForm.remove')} onClick={() => save({ ...p, relationships: rows.filter((_, j) => j !== i) })}>
              <Trash className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ))}
      <Button variant="outline" size="sm" className="w-fit" onClick={() => save({ ...p, relationships: [...rows, { name: '', relation: '', notes: '' }] })}>
        <Plus className="size-4" aria-hidden="true" /> {t('u.profileForm.addRelationship')}
      </Button>
      {openRelations && (
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {t('ct.rel.profilePointer')}
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={openRelations}>{t('ct.rel.openTab')}</Button>
        </p>
      )}
    </div>
  )
}

/** The lists, then the Summary that can stand in for them (a card's characters only). */
function PersonalityFields({ p, save }: { p: Profile; save: Save }) {
  const target = useId()
  const notes = !!useContext(SummaryContext)?.summary && summaryOn(p)
  return (
    <>
      <ListsAreNotes p={p} target={target} />
      <div className={cn('grid gap-3 @md:grid-cols-2', notes && 'opacity-75')}>
        {LISTS.map(([field]) => (
          <div key={field} className="min-w-0">
            <ChipField label={fieldName('lists', field)} value={p.lists?.[field]} onChange={(v) => save({ ...p, lists: { ...p.lists, [field]: v } })} />
          </div>
        ))}
      </div>
      <SummaryBlock p={p} save={save} id={target} />
    </>
  )
}

/** Said in a section while a Summary holds it. */
function HeldNote({ id, p }: { id: FormId; p: Profile }) {
  const t = useT()
  if ((id === 'closeness' || id === 'sexuality') && summaryHolds(p, id)) return <p className="rounded-md bg-fuchsia-500/10 px-2 py-1.5 text-xs">{t('pi.notes')}</p>
  if ((id !== 'cognition' && id !== 'behaviors') || !summaryHolds(p, id)) return null
  return <p className="rounded-md bg-violet-500/10 px-2 py-1.5 text-xs">{t(id === 'cognition' ? 'ps.heldCognition' : 'ps.heldBehaviors')}</p>
}

const PART_META: Record<IntimacyPart, SectionMeta> = {
  closeness: { id: 'closeness', titleKey: 'u.profileForm.closeness', Icon: Heart, accent: 'fuchsia', switchable: true },
  sexuality: { id: 'sexuality', titleKey: 'u.profileForm.sexuality', Icon: Fire, accent: 'fuchsia', switchable: true },
}

/** Closeness and Sexuality, each with its own switch and Fill empty, then the Summary that can stand in for them. */
function IntimacyFields({ p, save, mode, fill }: { p: Profile; save: Save; mode: Mode; fill?: FillControl }) {
  const t = useT()
  const target = useId()
  return (
    <>
      {INTIMACY_PARTS.map((id) => {
        const on = sectionOn(p, id)
        const s = PART_META[id]
        const count = counts(p, id, mode)
        return (
          <section key={id} aria-label={t(s.titleKey)} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border p-3" data-testid={`profile-part-${id}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={cn('text-sm font-semibold', !on && 'text-muted-foreground')}>{t(s.titleKey)}</h3>
              {count && <span className="text-xs tabular-nums text-muted-foreground">{t('pf.filled', { n: count[0], total: count[1] })}</span>}
              <div className="ml-auto flex items-center gap-2">
                {!!fill && on && Object.keys(emptyFields(p, id)).length > 0 && (
                  <Button variant="ghost" size="sm" className="h-7 text-xs max-md:h-11" disabled={fill.busy} onClick={() => fill.run(id)} title={t('u.profileForm.fillEmptyHint')}>
                    <MagicWand className="size-3.5" aria-hidden="true" />{t('u.profileForm.fillEmpty')}
                  </Button>
                )}
                <InChatsSwitch s={s} on={on} p={p} save={save} />
              </div>
            </div>
            {on && <HeldNote id={id} p={p} />}
            {on
              ? <div className={cn(summaryHolds(p, id) && 'opacity-75')}><SectionFields id={id} p={p} save={save} mode={mode} /></div>
              : <p className="text-xs text-muted-foreground">{offText(id, mode)}</p>}
          </section>
        )
      })}
      <SummaryBlock p={p} save={save} id={target} kind="intimacy" />
    </>
  )
}

function SectionFields({ id, p, save, mode, fill }: { id: FormId; p: Profile; save: Save; mode: Mode; fill?: FillControl }) {
  const t = useT()
  const grid = (children: ReactNode) => <div className="grid gap-3 @md:grid-cols-2">{children}</div>
  switch (id) {
    case 'identity': {
      const rows = IDENTITY_ROWS
      const bag = bagOf(p, 'identity')
      return grid(
        <>
          <RowsGrid p={p} save={save} pkey="identity" rows={rows} />
          <Chips p={p} save={save} pkey="identity" field="nicknames" label={fieldName('identity', 'nicknames')} />
          <div className="min-w-0 @md:col-span-2">
            <AreaField label={fieldName('identity', 'comment')} value={bag.comment as string | undefined} onChange={(comment) => save({ ...p, identity: { ...p.identity, comment } })} />
          </div>
        </>,
      )
    }
    case 'appearance':
      return grid(<RowsGrid p={p} save={save} pkey="appearance" rows={APPEARANCE} />)
    case 'personality':
      return <PersonalityFields p={p} save={save} />
    case 'cognition':
      return grid(<RowsGrid p={p} save={save} pkey="cognition" rows={COGNITION} />)
    case 'behaviors':
      return grid(<RowsGrid p={p} save={save} pkey="behaviors" rows={BEHAVIORS} />)
    case 'goals':
      return grid(<RowsGrid p={p} save={save} pkey="goals" rows={GOALS} />)
    case 'background':
      return grid(<RowsGrid p={p} save={save} pkey="background" rows={[...BACKGROUND, ['summary', 'Backstory']]} />)
    case 'circles':
      return grid(
        <>
          <Chips p={p} save={save} pkey="background" field="affiliations" label={fieldName('background', 'affiliations')} />
          <RowsGrid p={p} save={save} pkey="background" rows={CIRCLES} />
        </>,
      )
    case 'trauma':
      return grid(
        <>
          <Chips p={p} save={save} pkey="trauma" field="experiences" label={fieldName('trauma', 'experiences')} />
          <Chips p={p} save={save} pkey="trauma" field="triggers" label={fieldName('trauma', 'triggers')} />
          <RowsGrid p={p} save={save} pkey="trauma" rows={[['coping', 'Coping']]} />
        </>,
      )
    case 'relationships':
      return <RelationshipsEditor p={p} save={save} />
    case 'intimacy':
      return <IntimacyFields p={p} save={save} mode={mode} fill={fill} />
    case 'closeness':
      return grid(<RowsGrid p={p} save={save} pkey="closeness" rows={CLOSENESS} />)
    case 'sexuality':
      return grid(
        <>
          <RowsGrid p={p} save={save} pkey="sexuality" rows={SEXUALITY} />
          <Chips p={p} save={save} pkey="sexuality" field="turnOns" label={fieldName('sexuality', 'turnOns')} />
          <Chips p={p} save={save} pkey="sexuality" field="turnOffs" label={fieldName('sexuality', 'turnOffs')} />
          <Chips p={p} save={save} pkey="sexuality" field="kinks" label={fieldName('sexuality', 'kinks')} />
          <RowsGrid p={p} save={save} pkey="sexuality" rows={[['boundaries', 'Boundaries'], ['notes', 'Intimacy notes']]} />
        </>,
      )
    case 'notes':
      return mode === 'persona'
        ? <AreaField label={t('u.profileForm.otherText')} rows={4} value={p.notes?.description} onChange={(v) => save({ ...p, notes: { ...p.notes, description: v } })} />
        : (
          <div className="flex flex-col gap-3">
            <AreaField label={t('u.profileForm.otherDescriptionText')} rows={4} value={p.notes?.description} onChange={(v) => save({ ...p, notes: { ...p.notes, description: v } })} />
            <AreaField label={t('u.profileForm.otherPersonalityText')} rows={4} value={p.notes?.personality} onChange={(v) => save({ ...p, notes: { ...p.notes, personality: v } })} />
          </div>
        )
  }
}

/** What a switched-off section means, in the words of the screen. Some sections start off by themselves. */
function offText(id: string, mode: Mode): string {
  const why: MsgKey | null = id === 'sexuality' || id === 'closeness' ? 'pf.off.until' : id === 'trauma' || id === 'circles' || id === 'cognition' ? 'pf.off.filled' : null
  const text = tNow('pf.off', undefined, { target: tNow(mode === 'persona' ? 'pf.off.persona' : 'pf.off.card') })
  return why ? `${text} ${tNow(why)}` : text
}

/** The section's on/off switch with its words beside it: "In chats" says what the switch decides. */
function InChatsSwitch({ s, on, p, save }: { s: SectionMeta; on: boolean; p: Profile; save: Save }) {
  const t = useT()
  return (
    <label className="flex min-h-10 shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:min-h-0">
      <Switch checked={on} onCheckedChange={(v) => save({ ...p, sections: { ...p.sections, [s.id]: v } })} aria-label={t('u.profileForm.useInChatsAria', { title: t(s.titleKey) })} />
      {t('u.profileForm.inChats')}
    </label>
  )
}

function SectionCard({ s, p, save, mode, fill, anchor, on, count, fold }: {
  s: SectionMeta; p: Profile; save: Save; mode: Mode; fill?: FillControl; anchor: string; on: boolean; count: [number, number] | null
  /** the persona page folds each section into a row with a fill ring; the card editor shows them open */
  fold?: { open: boolean; toggle: () => void }
}) {
  const t = useT()
  const title = t(s.titleKey)
  const accent = ACCENTS[s.accent]
  const canFill = !!fill && on && fillable(s.id) && Object.keys(emptyFields(p, s.id)).length > 0
  if (fold) {
    const bodyId = `${anchor}-body`
    const some = !!count && count[0] > 0
    return (
      <section id={anchor} aria-label={title} className={cn('flex scroll-mt-14 flex-col rounded-xl border border-l-4 border-border bg-card @2xl:scroll-mt-2', fold.open && 'gap-3 pb-3', accent.border)} data-testid={`profile-section-${s.id}`}>
        <div className="flex min-h-14 items-center gap-2 pr-3">
          <button type="button" aria-expanded={fold.open} aria-controls={bodyId} onClick={fold.toggle} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-l-lg pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full border-[3px] text-caption font-semibold tabular-nums', some ? accent.ring : 'border-border text-muted-foreground')}>
              {count ? `${count[0]}/${count[1]}` : '–'}
            </span>
            <span className="flex min-w-0 flex-1 flex-col @lg:flex-row @lg:items-baseline @lg:gap-3">
              <span className={cn('text-sm font-bold', !on && 'text-muted-foreground')}>{t(s.titleKey)}</span>
              <span className="truncate text-xs text-muted-foreground">{blurb(s.id)}</span>
            </span>
            <CaretDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', fold.open && 'rotate-180')} aria-hidden="true" />
          </button>
          {canFill && (
            <Button variant="outline" size="sm" className="h-9 text-xs max-md:h-11" disabled={fill.busy} onClick={() => fill.run(s.id as SectionKey)} title={t('u.profileForm.fillEmptyHint')}>
              <MagicWand className="size-3.5" aria-hidden="true" /><span className="max-md:sr-only">{t('u.profileForm.fillEmpty')}</span>
            </Button>
          )}
          {s.switchable && <InChatsSwitch s={s} on={on} p={p} save={save} />}
        </div>
        {fold.open && (
          <div id={bodyId} className="flex flex-col gap-3 px-3">
            {s.id === 'appearance' && on && fill?.readPicture && (
              <Button variant="ghost" size="sm" className="h-8 w-fit text-xs" disabled={fill.busy || fill.readPicture.busy} onClick={fill.readPicture.open}>
                {fill.readPicture.busy ? <CircleNotch className="size-3.5 animate-spin" aria-hidden="true" /> : <ImageIcon className="size-3.5" aria-hidden="true" />}
                {fill.readPicture.busy ? t('ct.readingPicture') : t('ct.readPicture')}
              </Button>
            )}
            {s.hintKey && <p className="text-xs text-muted-foreground">{t(s.hintKey)}</p>}
            {on && <HeldNote id={s.id} p={p} />}
            {on ? <SectionFields id={s.id} p={p} save={save} mode={mode} fill={fill} /> : <p className="text-xs text-muted-foreground">{offText(s.id, mode)}</p>}
          </div>
        )}
      </section>
    )
  }
  return (
    <section id={anchor} aria-label={t(s.titleKey)} className={cn('flex scroll-mt-14 flex-col gap-3 rounded-lg border border-l-4 border-border p-3 @2xl:scroll-mt-2', accent.border)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', accent.chip)}>
          <s.Icon className="size-4" aria-hidden="true" />
        </span>
        <h2 className={cn('text-sm font-semibold', !on && 'text-muted-foreground')}>{t(s.titleKey)}</h2>
        <Badge variant="outline" className="text-caption">{tok(on ? sectionText(p, s.id) : '')}</Badge>
        {count && <span className="text-xs tabular-nums text-muted-foreground">{t('pf.filled', { n: count[0], total: count[1] })}</span>}
        <div className="ml-auto flex items-center gap-2">
          {canFill && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={fill.busy} onClick={() => fill.run(s.id as SectionKey)} title={t('u.profileForm.fillEmptyHint')}>
              <MagicWand className="size-3.5" aria-hidden="true" />{t('u.profileForm.fillEmpty')}
            </Button>
          )}
          {s.id === 'appearance' && on && fill?.readPicture && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={fill.busy || fill.readPicture.busy} onClick={fill.readPicture.open} title={t('ct.readPictureTip')}>
              {fill.readPicture.busy ? <CircleNotch className="size-3.5 animate-spin" aria-hidden="true" /> : <ImageIcon className="size-3.5" aria-hidden="true" />}
              {fill.readPicture.busy ? t('ct.readingPicture') : t('ct.readPicture')}
            </Button>
          )}
          {s.switchable && <InChatsSwitch s={s} on={on} p={p} save={save} />}
        </div>
      </div>
      {s.hintKey && <p className="text-xs text-muted-foreground">{t(s.hintKey)}</p>}
      {on && <HeldNote id={s.id} p={p} />}
      {on ? <SectionFields id={s.id} p={p} save={save} mode={mode} fill={fill} /> : <p className="text-xs text-muted-foreground">{offText(s.id, mode)}</p>}
    </section>
  )
}

function scrollToSection(anchor: string) {
  let reduce = false
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { /* old browser */ }
  document.getElementById(anchor)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

export function ProfileForm({ p, save, mode, fill, fold, skip, onOpenRelations, summary, layout, before = [] }: { p: Profile; /** sections edited somewhere else on the screen */ skip?: readonly SectionId[]; /** a character's card: the Summaries under Personality and Intimacy */ summary?: SummaryControls; save: Save; mode: Mode; fill?: FillControl; /** the sections become blocks the player arranges, after the ones in `before` */ layout?: LayoutMode; before?: TabBlock[]; /** fold each section into a row (Identity open at first) */ fold?: boolean; /** a character's card: opens its Relations tab from the Relationships section */ onOpenRelations?: () => void }) {
  const t = useT()
  const uid = useId()
  const [opened, setOpened] = useState<ReadonlySet<FormId>>(() => new Set<FormId>(['identity']))
  const toggle = (id: FormId) => setOpened((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const anchor = (id: FormId) => `${uid}-section-${id}`
  // a persona has no Cognition and no Closeness (the user plays it), so its Sexuality stands alone
  const meta = SECTIONS.filter((s) => !(skip as readonly string[] | undefined)?.includes(s.id)).filter((s) => (mode === 'persona' ? s.id !== 'cognition' && s.id !== 'intimacy' : s.id !== 'sexuality')).map((s) => {
    const count = counts(p, s.id, mode)
    return { s, on: !s.switchable || sectionOn(p, s.id as SectionId), count, done: !!count && count[0] > 0 }
  })
  return (
    // container queries: the form sits in panes of very different widths (the
    // character editor, the narrow persona pane), so it follows its own width
    <OpenRelations.Provider value={onOpenRelations ?? null}>
    <SummaryContext.Provider value={summary ?? null}>
    <div className="@container min-w-0">
    <div className={cn("flex min-w-0 flex-col gap-3", !fold && !layout && "@2xl:grid @2xl:grid-cols-[170px_minmax(0,1fr)] @2xl:items-start @2xl:gap-4")}>
      {!fold && (
      <>
      {!layout && <nav aria-label={t('pf.nav')} className="hidden @2xl:sticky @2xl:top-2 @2xl:flex @2xl:flex-col @2xl:gap-0.5">
        {meta.map(({ s, on, done }) => (
          <button
            key={s.id}
            type="button"
            onClick={() => { if (fold) setOpened((cur) => new Set(cur).add(s.id)); requestAnimationFrame(() => scrollToSection(anchor(s.id))) }}
            className={cn('flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent', !on && 'opacity-50')}
          >
            <span className={cn('flex size-5 shrink-0 items-center justify-center rounded', ACCENTS[s.accent].chip)}>
              <s.Icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate">{t(s.titleKey)}</span>
            {done && <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label={t('u.profileForm.hasFilledFields')} />}
          </button>
        ))}
      </nav>}
      {/* all section chips at once, wrapping to a second line: a scrolled row hid its end and could not be moved with a mouse */}
      <nav aria-label={t('pf.nav')} className={cn("sticky top-0 z-10 -mx-1 flex min-w-0 max-w-full flex-wrap gap-1.5 bg-background px-1 py-1.5", !layout && "@2xl:hidden")}>
        {meta.map(({ s, on, done }) => (
          <button
            key={s.id}
            type="button"
            onClick={() => { if (fold) setOpened((cur) => new Set(cur).add(s.id)); requestAnimationFrame(() => scrollToSection(anchor(s.id))) }}
            className={cn('flex shrink-0 items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs', !on && 'opacity-50')}
          >
            <s.Icon className={cn('size-3.5 rounded-sm', ACCENTS[s.accent].chip, 'bg-transparent')} aria-hidden="true" />
            {t(s.titleKey)}
            {done && <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-label={t('u.profileForm.hasFilledFields')} />}
          </button>
        ))}
      </nav>
      </>
      )}
      <div className="flex min-w-0 flex-col gap-3">
        <TabBlocks mode={layout} items={[...before, ...meta.map(({ s, on, count }) => ({
          id: s.id, label: t(s.titleKey), content: <SectionCard key={s.id} s={s} p={p} save={save} mode={mode} fill={fill} anchor={anchor(s.id)} on={on} count={count} fold={fold ? { open: opened.has(s.id), toggle: () => toggle(s.id) } : undefined} />
        }))]} />
      </div>
    </div>
    </div>
    </SummaryContext.Provider>
    </OpenRelations.Provider>
  )
}
