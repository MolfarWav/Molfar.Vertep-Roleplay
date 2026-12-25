// The hub's Profiles tab: the five built-in DM profiles (the levels: open, change, roll back) and the
// player's own. Prompts are shared by every chat that uses the profile. One Save for the page
// (with an "unsaved" mark and a warning before leaving); a block resets to its default on its own.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { CaretRight, CircleNotch, Copy, Eye, EyeSlash, FloppyDisk, Lock, Plus, Star, Trash, ArrowCounterClockwise } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import {
  createProfile, draftOf, eventBlockOk, isDirty, makeDefaultProfile, refreshWorldProfiles, removeProfile, resetProfileBlock, saveProfileDraft, useWorldProfiles,
  type ProfileDraft,
} from '@/lib/world-profiles'
import { WORLD_CAST_FREQS, type WorldBlockKey, type WorldLevel, type WorldProfile, type WorldProfileDefaults, type WorldProfileOptions } from '@/lib/world'
import { NumControl, Segmented } from '@/components/ui/setting-row'
import { DiceFields } from './dice-fields'
import { LEVEL_ICON, LEVEL_TONE, LevelChip, useProfileHint, useProfileName } from './world-common'
import { OwnMark } from './world-profile-picker'
import { LearnedMemoryCard, MEMORY_ID, MemoryRow } from './world-memory'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const EVENT_LEVELS: WorldLevel[] = ['living', 'director', 'antagonist', 'anime', 'fanservice', 'chaos']
/** The levels where a hard event can be set up one reply ahead (#606): the plugin's LEAD_LEVELS. */
const LEAD_LEVELS: WorldLevel[] = ['director', 'antagonist', 'anime', 'fanservice']
const BASES: WorldProfile['base'][] = ['chronicler', 'living', 'director', 'antagonist', 'anime', 'fanservice', 'chaos']
export const NEW_PROFILE = '__new__'

/** "Default": the profile a new chat starts with. In the list it is the short word; in the editor's header the longer one. */
function DefaultMark({ long = false }: { long?: boolean }) {
  const t = useT()
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-1.5 text-caption font-medium leading-4 text-primary" data-testid="profile-default-mark">
      <Star className="size-3" weight="fill" aria-hidden="true" />
      {t(long ? 'world.prof.defaultFor' : 'world.prof.default')}
    </span>
  )
}

const BLOCK_TITLE: Record<WorldBlockKey, MsgKey> = { keeper: 'world.block.keeper', level: 'world.block.level', shared: 'world.block.shared', event: 'world.block.event', life: 'world.block.life' }
const BLOCK_HINT: Record<WorldBlockKey, MsgKey> = { keeper: 'world.block.keeper.hint', level: 'world.block.level.hint', shared: 'world.block.shared.hint', event: 'world.block.event.hint', life: 'world.block.life.hint' }

// ---------- the list (left pane) ----------

export function ProfileList({ selectedId, onSelect, onNew, memory }: { selectedId: string | null; onSelect: (id: string) => void; onNew: () => void; memory: { rules: number; waiting: number } | null }) {
  const t = useT()
  const list = useWorldProfiles((s) => s.list)
  const error = useWorldProfiles((s) => s.error)
  const nameOf = useProfileName()
  useEffect(() => { void refreshWorldProfiles() }, [])
  const row = (p: WorldProfile) => {
    const Icon = LEVEL_ICON[p.base]
    return (
      <li key={p.id}>
        <button
          type="button"
          onClick={() => onSelect(p.id)}
          aria-current={p.id === selectedId ? 'true' : undefined}
          data-testid="world-profile"
          className={cn('relative flex min-h-12 w-full flex-col justify-center gap-0.5 rounded-md px-2 py-1.5 text-left text-sm', p.id === selectedId ? 'bg-accent' : 'hover:bg-accent/50')}
        >
          <span className="flex min-w-0 items-center gap-1.5 font-medium">
            <Icon className={cn('size-4 shrink-0', LEVEL_TONE[p.base].icon)} aria-hidden="true" />
            <span className="min-w-0 truncate">{nameOf(p)}</span>
            {!p.builtIn && <OwnMark />}
            {p.default && <DefaultMark />}
            {p.changed && <span className="ml-auto shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 text-caption font-medium leading-4 text-amber-700 dark:text-amber-300">{t('world.block.changed')}</span>}
          </span>
          <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
            {!p.builtIn && <LevelChip level={p.base} />}
            <span>{t('world.prof.chats', { n: p.chats })}</span>
          </span>
        </button>
      </li>
    )
  }
  const builtIn = list?.filter((p) => p.builtIn) ?? []
  const own = list?.filter((p) => !p.builtIn) ?? []
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="p-1.5">
        <MemoryRow selected={selectedId === MEMORY_ID} onSelect={() => onSelect(MEMORY_ID)} overview={memory} />
        {error && <p className="p-2 text-xs text-destructive">{t('world.list.loadError', { error })}</p>}
        {!list && !error && <p className="p-2 text-xs text-muted-foreground">{t('chats.panel.loading')}</p>}
        <Button variant="outline" size="sm" className="mb-1 w-full max-md:h-10" onClick={onNew} aria-current={selectedId === NEW_PROFILE ? 'true' : undefined}>
          <Plus className="size-4" aria-hidden="true" />{t('world.prof.new')}
        </Button>
        {list && <h3 className="px-2 pt-2 pb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">{t('world.prof.builtIn')}</h3>}
        <ul className="flex flex-col">{builtIn.map(row)}</ul>
        {list && <h3 className="px-2 pt-3 pb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">{t('world.prof.mine')}</h3>}
        {list && own.length === 0 && <p className="px-2 pb-2 text-xs text-muted-foreground">{t('world.prof.noOwn')}</p>}
        <ul className="flex flex-col">{own.map(row)}</ul>
      </div>
    </ScrollArea>
  )
}

// ---------- pieces of the editor ----------

function AutoTextarea({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  // grows with its text, to about 20 lines; then it scrolls
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <Textarea
      ref={ref}
      value={value}
      aria-label={label}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      className={cn('max-h-[27rem] min-h-20 resize-none overflow-y-auto font-mono text-xs leading-[1.35rem]', className)}
    />
  )
}

function DefaultsSection({ base, defaults, onChange }: { base: WorldLevel; defaults: WorldProfileDefaults; onChange: (d: WorldProfileDefaults) => void }) {
  const t = useT()
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
      <div>
        <h3 className="text-sm font-medium">{t('world.prof.defaults')}</h3>
        <p className="text-xs text-muted-foreground">{t('world.prof.defaultsHint')}</p>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>{t('world.everyN')}</span>
        <NumControl label={t('world.everyN')} value={defaults.everyN} min={1} max={50} onCommit={(n) => onChange({ ...defaults, everyN: n })} />
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0">{t('world.still')}<span className="block text-xs text-muted-foreground">{t('world.stillHint')}</span></span>
        <NumControl label={t('world.still')} value={defaults.stagnation} min={0} max={50} onCommit={(n) => onChange({ ...defaults, stagnation: n })} />
      </label>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0">{t('world.transition')}<span className="block text-xs text-muted-foreground">{t('world.transitionHint')}</span></span>
        <Switch checked={defaults.onTransition} onCheckedChange={(v) => onChange({ ...defaults, onTransition: v })} aria-label={t('world.transition')} />
      </div>
      {EVENT_LEVELS.includes(base) && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0">{t('world.insert')}<span className="block text-xs text-muted-foreground">{t('world.insertHint')}</span></span>
          <Switch checked={defaults.insert} onCheckedChange={(v) => onChange({ ...defaults, insert: v })} aria-label={t('world.insert')} />
        </div>
      )}
    </section>
  )
}

const CLOCK_MIN = 2
const CLOCK_MAX = 50

/** Who moves the fronts' clocks, and whether news follows the clock; for levels above chronicler. */
function OptionsSection({ base, options, onChange }: { base: WorldLevel; options: WorldProfileOptions; onChange: (o: WorldProfileOptions) => void }) {
  const t = useT()
  const code = options.clocks === 'code'
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-3" data-testid="profile-options">
      <div>
        <h3 className="text-sm font-medium">{t('world.opt.title')}</h3>
        <p className="text-xs text-muted-foreground">{t('world.profileScope.sharedOptionsHelp')}</p>
      </div>
      <div role="radiogroup" aria-label={t('world.opt.clocks')} className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">{t('world.opt.clocks')}</span>
        {(['model', 'code'] as const).map((v) => (
          <label key={v} className={cn('flex cursor-pointer items-start gap-2 rounded-md border p-2 max-md:min-h-11', options.clocks === v ? 'border-primary bg-primary/5' : 'border-border')}>
            <input type="radio" name="clocks" checked={options.clocks === v} onChange={() => onChange({ ...options, clocks: v })} className="mt-1 accent-cta" />
            <span className="min-w-0">
              {t(`world.opt.clocks.${v}` as MsgKey)}
              <span className="block text-xs text-muted-foreground">{t(`world.opt.clocks.${v}.hint` as MsgKey)}</span>
            </span>
          </label>
        ))}
      </div>
      {code && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0">{t('world.opt.every')}<span className="block text-xs text-muted-foreground">{t('world.opt.everyHint')}</span></span>
          <NumControl label={t('world.opt.every')} value={options.clockEvery} min={CLOCK_MIN} max={CLOCK_MAX} onCommit={(n) => onChange({ ...options, clockEvery: n })} />
        </label>
      )}
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0">{t('world.opt.news')}<span className="block text-xs text-muted-foreground">{t('world.opt.newsHint')}</span></span>
        <Switch checked={options.eventByClock} onCheckedChange={(v) => onChange({ ...options, eventByClock: v })} aria-label={t('world.opt.news')} />
      </div>
      <div className="flex items-center justify-between gap-3 text-sm" data-testid="profile-breather">
        <span className="min-w-0">{t('world.opt.breather')}<span className="block text-xs text-muted-foreground">{t('world.opt.breatherHint')}</span></span>
        <NumControl label={t('world.opt.breather')} value={options.breather ?? 4} min={0} max={20} onCommit={(n) => onChange({ ...options, breather: n })} />
      </div>
      {LEAD_LEVELS.includes(base) && (
        <div className="flex items-center justify-between gap-3 text-sm" data-testid="profile-lead">
          <span className="min-w-0">{t('world.opt.lead')}<span className="block text-xs text-muted-foreground">{t('world.opt.leadHint')}</span></span>
          <Switch checked={options.leadUp !== false} onCheckedChange={(v) => onChange({ ...options, leadUp: v })} aria-label={t('world.opt.lead')} />
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0">{t('world.prof.opt.deck')}<span className="block text-xs text-muted-foreground">{t('world.prof.opt.deckHint')}</span></span>
        <Switch checked={options.deck} onCheckedChange={(v) => onChange({ ...options, deck: v })} aria-label={t('world.prof.opt.deck')} />
      </div>
      <div className="flex items-center justify-between gap-3 text-sm" data-testid="profile-life">
        <span className="min-w-0">{t('world.opt.diceLife')}<span className="block text-xs text-muted-foreground">{t('world.opt.diceLifeHint')}</span></span>
        <NumControl label={t('world.opt.diceLife')} value={options.diceLife} min={0} max={100} onCommit={(n) => onChange({ ...options, diceLife: n })} />
      </div>
      <fieldset className="flex flex-col gap-3 rounded-md border border-sky-500/40 bg-sky-500/[0.03] p-3" data-testid="profile-cast-start">
        <legend className="px-1 text-xs font-semibold text-sky-700 dark:text-sky-300">{t('world.profileScope.castStart')}</legend>
        <p className="text-xs text-muted-foreground">{t('world.profileScope.castStartHelp')}</p>
        <div className="flex flex-col gap-1.5 text-sm" data-testid="profile-cast">
          <span className="font-medium">{t('world.prof.opt.cast')}</span>
          <Segmented
            label={t('world.prof.opt.cast')}
            value={options.cast ?? 'normal'}
            className="w-full [&>button]:flex-1"
            options={WORLD_CAST_FREQS.map((f) => ({ id: f, label: t(`world.cast.freq.${f}` as MsgKey) }))}
            onChange={(v) => onChange({ ...options, cast: v })}
          />
          <span className="text-xs text-muted-foreground">{t(`world.cast.freq.${options.cast ?? 'normal'}.hint` as MsgKey)}</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm" data-testid="profile-cast-deck">
          <span className="min-w-0">{t('world.prof.opt.castDeck')}<span className="block text-xs text-muted-foreground">{t('world.prof.opt.castDeckHint')}</span></span>
          <Switch checked={options.castDeck !== false} onCheckedChange={(v) => onChange({ ...options, castDeck: v })} aria-label={t('world.prof.opt.castDeck')} />
        </div>
      </fieldset>
      <div className="-mx-3 flex flex-col border-t border-border">
        <DiceFields
          mode={options.dice}
          stat={options.diceStat}
          chance={options.diceChance}
          tilt={options.diceTilt}
          pace={options.dicePace}
          when={options.diceWhen}
          fit={options.diceFit !== false}
          guard={options.diceGuard !== false}
          onChange={(patch) => onChange({ ...options, ...patch })}
        />
      </div>
    </section>
  )
}

function BlockCard({ k, text, dflt, changed, onChange, onReset }: {
  k: WorldBlockKey
  text: string
  dflt: string
  changed: boolean
  onChange: (v: string) => void
  /** absent while a profile is being made: nothing to roll back to on the server */
  onReset?: () => void
}) {
  const t = useT()
  const [showDefault, setShowDefault] = useState(false)
  const bad = k === 'event' && !eventBlockOk(text)
  const differs = text.replace(/\r\n/g, '\n').trim() !== dflt.trim()
  return (
    <section className="flex flex-col gap-2 rounded-md border border-border bg-card p-3" data-testid={`block-${k}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">{t(BLOCK_TITLE[k])}</h3>
        {(changed || differs) && <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 text-caption font-medium leading-4 text-amber-700 dark:text-amber-300">{t('world.block.changed')}</span>}
      </div>
      <p className="text-xs text-muted-foreground">{t(BLOCK_HINT[k], { event: '{event}' })}</p>
      <AutoTextarea value={text} onChange={onChange} label={t(BLOCK_TITLE[k])} className={bad ? 'border-destructive' : ''} />
      {bad && <p className="text-xs text-destructive">{t('world.block.needEvent', { event: '{event}' })}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => setShowDefault((v) => !v)} aria-expanded={showDefault}>
          {showDefault ? <EyeSlash className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          {showDefault ? t('world.block.hideDefault') : t('world.block.showDefault')}
        </Button>
        {(changed || differs) && (
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={onReset ?? (() => onChange(dflt))}>
            <ArrowCounterClockwise className="size-4" aria-hidden="true" />{t('world.block.reset')}
          </Button>
        )}
        <span className="ml-auto text-caption tabular-nums text-muted-foreground">{t('world.block.len', { n: text.length, max: 6000 })}</span>
      </div>
      {showDefault && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">{t('world.block.defaultLabel')}</p>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-2 font-mono text-xs leading-[1.35rem]">{dflt}</pre>
        </div>
      )}
    </section>
  )
}

function OutputCard({ text }: { text: string }) {
  const t = useT()
  return (
    <section className="flex flex-col gap-2 rounded-md border border-dashed border-border bg-muted/30 p-3" data-testid="block-output">
      <h3 className="flex items-center gap-1.5 text-sm font-medium"><Lock className="size-4 text-muted-foreground" aria-hidden="true" />{t('world.prof.output')}</h3>
      <p className="text-xs text-muted-foreground">{t('world.prof.outputWhy')}</p>
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-background/60 p-2 font-mono text-xs leading-[1.35rem] text-muted-foreground">{text}</pre>
    </section>
  )
}

/** Compact scope launcher: its help stays visible while detailed controls live in a focused dialog. */
function ProfileScope({ id, title, help, summary, tone, children }: { id: string; title: string; help: string; summary: string; tone: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="flex flex-col" data-testid={`profile-scope-${id}`}>
      <Button variant="outline" size="sm" className={cn('h-auto min-h-9 justify-between gap-3 whitespace-normal border-l-2 text-left max-md:min-h-11', tone)} onClick={() => setOpen(true)}>
        <span className="flex min-w-0 flex-1 flex-col gap-1 py-1">
          <span className="font-semibold">{title}</span>
          <span className="text-xs font-normal leading-snug text-muted-foreground">{help}</span>
          <span className="text-xs font-medium text-foreground">{summary}</span>
        </span>
        <CaretRight className="shrink-0" aria-hidden="true" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{help}</DialogDescription></DialogHeader>
          <div className="flex flex-col gap-3">{children}</div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function ProfileScopes({ base, defaults, options, onDefaults, onOptions, blocks, output, onBlock, onReset }: {
  base: WorldLevel; defaults: WorldProfileDefaults; options: WorldProfileOptions;
  onDefaults: (v: WorldProfileDefaults) => void; onOptions: (v: WorldProfileOptions) => void;
  blocks: Array<{ key: WorldBlockKey; text: string; dflt: string; changed: boolean }>;
  output: string; onBlock: (key: WorldBlockKey, value: string) => void; onReset?: (key: WorldBlockKey) => void;
}) {
  const t = useT()
  return <div className="flex flex-col gap-3">
    <ProfileScope id="rules" title={t('world.profileScope.rules')} help={t('world.profileScope.rulesHelp')} summary={t('world.profileScope.interval', { n: defaults.everyN, quiet: defaults.stagnation })} tone="border-l-sky-500">
      <DefaultsSection base={base} defaults={defaults} onChange={onDefaults} />
    </ProfileScope>
    {base !== 'chronicler' && <ProfileScope id="play" title={t('world.profileScope.play')} help={t('world.profileScope.playHelp')} summary={t('world.profileScope.behavior', { clock: t(('world.opt.clocks.' + options.clocks) as MsgKey), dice: t(('world.opt.dice.' + options.dice) as MsgKey) })} tone="border-l-violet-500">
      <OptionsSection base={base} options={options} onChange={onOptions} />
    </ProfileScope>}
    <ProfileScope id="prompts" title={t('world.profileScope.prompts')} help={t('world.profileScope.promptsHelp')} summary={t('world.profileScope.promptCount', { n: blocks.length })} tone="border-l-amber-500">
      {blocks.map((b) => <BlockCard key={b.key} k={b.key} text={b.text} dflt={b.dflt} changed={b.changed} onChange={(v) => onBlock(b.key, v)} onReset={onReset ? () => onReset(b.key) : undefined} />)}
      <OutputCard text={output} />
    </ProfileScope>
  </div>
}

// ---------- the editor of an existing profile ----------

export function ProfileEditor({ profile, onDirty, onGone, onOpenProfile }: { profile: WorldProfile; onDirty: (d: boolean) => void; onGone: () => void; onOpenProfile: (id: string) => void }) {
  const t = useT()
  const nameOf = useProfileName()
  const hintOf = useProfileHint()
  const [confirm, confirmDialog] = useConfirm()
  const [draft, setDraft] = useState<ProfileDraft>(() => draftOf(profile))
  const [busy, setBusy] = useState(false)
  const dirty = isDirty(profile, draft)
  const eventBad = profile.blocks.some((b) => b.key === 'event' && !eventBlockOk(draft.blocks.event ?? ''))
  const nameBad = !profile.builtIn && !draft.name.trim()
  useEffect(() => { onDirty(dirty) }, [dirty, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])

  const save = async () => {
    setBusy(true)
    try {
      await saveProfileDraft(profile, draft)
      toast.success(t('world.prof.saved'))
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const resetBlock = async (key: WorldBlockKey) => {
    if (!(await confirm({ title: t('world.block.resetTitle', { block: t(BLOCK_TITLE[key]) }), description: t('world.block.resetWarn'), actionLabel: t('world.block.reset') }))) return
    const dflt = profile.blocks.find((b) => b.key === key)?.default ?? ''
    try {
      await resetProfileBlock(profile, key)
      setDraft((d) => ({ ...d, blocks: { ...d.blocks, [key]: dflt } }))
    } catch (e) {
      toast.error(errText(e))
    }
  }

  const duplicate = async () => {
    setBusy(true)
    try {
      const dflt = Object.fromEntries(profile.blocks.map((b) => [b.key, b.default]))
      const res = await createProfile({
        name: t('world.prof.copy', { name: nameOf(profile) }),
        description: profile.builtIn ? hintOf(profile) : profile.description,
        base: profile.base,
        defaults: profile.defaults,
        options: profile.options,
        blocks: Object.fromEntries(profile.blocks.map((b) => [b.key, b.text])),
        levelDefaults: dflt,
      })
      toast.success(t('world.prof.created'))
      onOpenProfile(res.id)
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const makeDefault = async () => {
    setBusy(true)
    try {
      await makeDefaultProfile(profile.id)
      toast.success(t('world.prof.defaultSet', { name: nameOf(profile) }))
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const level = t(`world.level.${profile.base}` as MsgKey)
    const warn = (profile.chats > 0 ? t('world.prof.deleteWarn', { n: profile.chats, level }) : t('world.prof.deleteWarn0')) + (profile.default ? ` ${t('world.prof.deleteDefault')}` : '')
    if (!(await confirm({ title: t('world.prof.deleteTitle', { name: profile.name }), description: warn, actionLabel: t('world.prof.delete') }))) return
    try {
      await removeProfile(profile.id)
      toast.success(t('world.prof.deleted'))
      onDirty(false)
      onGone()
    } catch (e) {
      toast.error(errText(e))
    }
  }

  const Icon = LEVEL_ICON[profile.base]
  return (
    <div className="flex flex-col gap-4" data-testid="profile-editor">
      <div className="sticky top-0 z-10 -mx-3 -mt-3 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur md:-mx-5 md:-mt-5 md:px-5">
        <Icon className={cn('size-5 shrink-0', LEVEL_TONE[profile.base].icon)} aria-hidden="true" />
        <h2 className="min-w-0 flex-1 truncate font-heading text-lg">{nameOf(profile)}</h2>
        {profile.default ? (
          <DefaultMark long />
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="max-md:h-10"
            disabled={busy}
            onClick={() => void makeDefault()}
            title={t('world.prof.makeDefaultTitle', { name: nameOf(profile) })}
            aria-label={t('world.prof.makeDefaultTitle', { name: nameOf(profile) })}
            data-testid="profile-make-default"
          >
            {busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <Star className="size-4" aria-hidden="true" />}{t('world.prof.makeDefault')}
          </Button>
        )}
        {dirty && <span className="text-xs font-medium text-amber-700 dark:text-amber-300" role="status">{t('world.prof.dirty')}</span>}
        {dirty && (
          <Button variant="ghost" size="sm" className="max-md:h-10" disabled={busy} onClick={() => setDraft(draftOf(profile))}>{t('world.prof.discard')}</Button>
        )}
        <Button size="sm" className="max-md:h-10" disabled={!dirty || busy || eventBad || nameBad} onClick={() => void save()}>
          <FloppyDisk className="size-4" aria-hidden="true" />{t('world.prof.save')}
        </Button>
      </div>

      {profile.builtIn ? (
        <p className="text-sm text-muted-foreground">{hintOf(profile)}</p>
      ) : (
        <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('world.prof.name')}</span>
            <Input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-10 md:h-9" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('world.prof.desc')}</span>
            <Textarea value={draft.description} maxLength={300} rows={2} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </label>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{t('world.prof.base')}</span>
            <LevelChip level={profile.base} />
            <span className="w-full text-xs text-muted-foreground">{t('world.prof.baseHint')}</span>
          </div>
        </section>
      )}

      <ProfileScopes base={profile.base} defaults={draft.defaults} options={draft.options}
        onDefaults={(defaults) => setDraft({ ...draft, defaults })} onOptions={(options) => setDraft({ ...draft, options })}
        blocks={profile.blocks.map((b) => ({ key: b.key, text: draft.blocks[b.key] ?? '', dflt: b.default, changed: b.changed }))}
        output={profile.output} onBlock={(key, value) => setDraft((d) => ({ ...d, blocks: { ...d.blocks, [key]: value } }))}
        onReset={(key) => void resetBlock(key)} />
      <LearnedMemoryCard />

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <Button variant="outline" className="max-md:h-10" disabled={busy} onClick={() => void duplicate()}>
          <Copy className="size-4" aria-hidden="true" />{t('world.prof.duplicate')}
        </Button>
        {!profile.builtIn && (
          <Button variant="outline" className="text-destructive hover:text-destructive max-md:h-10" disabled={busy} onClick={() => void remove()}>
            <Trash className="size-4" aria-hidden="true" />{t('world.prof.delete')}
          </Button>
        )}
      </div>
      {confirmDialog}
    </div>
  )
}

// ---------- making a profile ----------

export function NewProfileEditor({ onDirty, onCreated, onCancel }: { onDirty: (d: boolean) => void; onCreated: (id: string) => void; onCancel: () => void }) {
  const t = useT()
  const list = useWorldProfiles((s) => s.list)
  const [base, setBase] = useState<WorldProfile['base']>('living')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const builtIn = list?.find((p) => p.id === base)
  const levelDefaults = useMemo(() => Object.fromEntries((builtIn?.blocks ?? []).map((b) => [b.key, b.default])), [builtIn])
  const [defaults, setDefaults] = useState<WorldProfileDefaults>({ everyN: 5, stagnation: 6, onTransition: true, insert: true })
  const [options, setOptions] = useState<WorldProfileOptions>({ clocks: 'model', clockEvery: 6, eventByClock: false, deck: false, dice: 'off', diceStat: 'auto', diceChance: 25, diceTilt: 'even', diceLife: 0, dicePace: 0, breather: 4, leadUp: true, cast: 'normal', castDeck: true })
  const [blocks, setBlocks] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  // a new base starts from that level's texts and numbers
  useEffect(() => {
    if (!builtIn) return
    setBlocks(Object.fromEntries(builtIn.blocks.map((b) => [b.key, b.text])))
    setDefaults({ ...builtIn.defaults })
    setOptions({ ...builtIn.options })
  }, [builtIn?.id, !!builtIn])
  const touched = name.trim() !== '' || description.trim() !== ''
  useEffect(() => { onDirty(touched) }, [touched, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])
  const eventBad = !eventBlockOk(blocks.event ?? '')
  const keys = (builtIn?.blocks ?? []).map((b) => b.key)

  const create = async () => {
    setBusy(true)
    try {
      const res = await createProfile({ name, description, base, defaults, options, blocks, levelDefaults })
      toast.success(t('world.prof.created'))
      onDirty(false)
      onCreated(res.id)
    } catch (e) {
      toast.error(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="profile-editor-new">
      <div className="sticky top-0 z-10 -mx-3 -mt-3 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur md:-mx-5 md:-mt-5 md:px-5">
        <h2 className="min-w-0 flex-1 truncate font-heading text-lg max-md:basis-full">{t('world.prof.new')}</h2>
        <Button variant="ghost" size="sm" className="max-md:h-10" onClick={onCancel}>{t('home.cancel')}</Button>
        <Button size="sm" className="max-md:h-10" disabled={!name.trim() || busy || eventBad || !builtIn} onClick={() => void create()}>
          <FloppyDisk className="size-4" aria-hidden="true" />{t('world.prof.create')}
        </Button>
      </div>

      <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('world.prof.name')}</span>
          <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('world.prof.namePh')} className="h-10 md:h-9" autoFocus />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('world.prof.desc')}</span>
          <Textarea value={description} maxLength={300} rows={2} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="flex flex-col gap-1.5 text-sm">
          <span id="new-profile-base" className="font-medium">{t('world.prof.base')}</span>
          <Select value={base} onValueChange={(v) => { if (v) setBase(v as WorldProfile['base']) }}>
            <SelectTrigger aria-labelledby="new-profile-base" className="h-10 w-full md:h-9">
              <SelectValue>
                {(v: string) => {
                  const l = BASES.find((x) => x === v)
                  if (!l) return null
                  const Icon = LEVEL_ICON[l]
                  return (
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className={cn('size-4 shrink-0', LEVEL_TONE[l].icon)} aria-hidden="true" />
                      <span className="truncate">{t(`world.level.${l}` as MsgKey)}</span>
                    </span>
                  )
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="w-auto min-w-(--anchor-width) max-w-[min(26rem,calc(100vw-2rem))]">
              {BASES.map((l) => {
                const Icon = LEVEL_ICON[l]
                return (
                  <SelectItem key={l} value={l} className="items-start py-1.5 max-md:min-h-11">
                    <Icon className={cn('mt-0.5 size-4 shrink-0', LEVEL_TONE[l].icon)} aria-hidden="true" />
                    <span className="flex min-w-0 flex-col whitespace-normal">
                      <span className="font-medium">{t(`world.level.${l}` as MsgKey)}</span>
                      <span className="text-xs font-normal text-muted-foreground">{t(`world.level.${l}.hint` as MsgKey)}</span>
                    </span>
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('world.level.' + base + '.hint' as MsgKey)}</p>
          <p className="text-xs text-muted-foreground">{t('world.prof.baseHint')}</p>
        </div>
      </section>

      {builtIn && <ProfileScopes base={base} defaults={defaults} options={options} onDefaults={setDefaults} onOptions={setOptions}
        blocks={keys.map((key) => ({ key: key as WorldBlockKey, text: blocks[key] ?? '', dflt: levelDefaults[key] ?? '', changed: false }))}
        output={builtIn.output} onBlock={(key, value) => setBlocks((b) => ({ ...b, [key]: value }))} />}
    </div>
  )
}

/** Used by the hub to jump to a profile after "Edit profile" (focusWorldProfileId). */
export function useFocusedProfile(onFocus: (id: string) => void) {
  const focus = useApp((s) => s.focusWorldProfileId)
  useEffect(() => {
    if (!focus) return
    useApp.setState({ focusWorldProfileId: null })
    onFocus(focus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])
}

