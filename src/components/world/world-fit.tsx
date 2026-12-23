// "Scene and story": what kind of scene this is, what kind of story, and how large an event the World DM may bring into it.
// The switch, the two pickers (the player's word goes over the Dashboard's and the card's), the types the story borders on,
// one line about a big event that waits, and the log: what was drawn, sent, made smaller or held, and why.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { FilmSlate } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Fold } from '@/components/ui/fold'
import { Input } from '@/components/ui/input'
import { Section } from '@/components/ui/section'
import { SettingRow } from '@/components/ui/setting-row'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleChip } from '@/components/ui/toggle-chip'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { resolveLanguage, type MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import {
  deleteWorldGenre, loadWorld, loadWorldFit, readStory, saveWorldFit, saveWorldGenre, WORLD_GENRE_NAME, WORLD_GENRE_TEXT, WORLD_KIND_GROUPS, WORLD_NEAR, WORLD_NEAR_MAX, WORLD_STORY_TYPES,
  type WorldFit, type WorldGenre, type WorldFitLine, type WorldSceneKind, type WorldStoryType, type WorldView,
} from '@/lib/world'
import { LANG_ENGLISH } from '@/lib/world-start'

type T = ReturnType<typeof useT>

export const kindName = (t: T, kind: string): string => t(`world.kind.${kind}` as MsgKey)
export const storyName = (t: T, type: string): string => t(`world.type.${type}` as MsgKey)
/** the user's own genre goes by the name they gave it */
const storyLabel = (t: T, story: { type: string; own?: WorldGenre }): string => story.own?.name ?? storyName(t, story.type)
const OWN = 'own:'
const sizeName = (t: T, size: string): string => t(`world.size.${size}` as MsgKey)

/** The tile's line and the card's chip: "walk · comedy"; null when neither is known. */
export function fitSummary(t: T, fit: WorldFit | null | undefined): string | null {
  if (!fit) return null
  const parts = [fit.kind ? kindName(t, fit.kind) : '', fit.story ? storyLabel(t, fit.story) : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** What was just picked and is still being saved; a missing key = nothing picked there. */
export interface FitDraft { on?: boolean; kind?: WorldSceneKind | ''; story?: { type: WorldStoryType; own?: WorldGenre; near?: WorldStoryType[] } | null; read?: { about: string; style: string } }

/** The scene and the story with the unsaved picks over what the engine said. A new type brings the types it borders on, as the plugin
 *  will: without them a tap on a neighbour before the answer came would save that one alone. */
export function withDraft(fit: WorldFit, draft: FitDraft): Pick<WorldFit, 'kind' | 'by' | 'story'> {
  const auto = fit.sensorKind ?? fit.dmKind ?? null
  return {
    kind: draft.kind === undefined ? fit.kind : draft.kind || auto,
    by: draft.kind === undefined ? fit.by : draft.kind ? 'player' : fit.sensorKind ? 'sensor' : fit.dmKind ? 'dm' : '',
    story: draft.story === undefined ? fit.story
      : draft.story ? { type: draft.story.type, ...(draft.story.own ? { own: draft.story.own } : {}), near: draft.story.near ?? [...WORLD_NEAR[draft.story.type]], by: 'player' } : fit.autoStory,
  }
}

/** What the story is about and how it is told, with the unsaved edit over what the engine said: the button that replaces the player's
 *  words asks first, also in the moment before the save is answered. */
export function toldBy(fit: WorldFit, draft: FitDraft): { about: string; style: string; by?: 'dm' | 'player' } | null {
  return draft.read ? { ...draft.read, by: 'player' } : fit.read ?? null
}

/** The player picked another type than the card reads as: how the DM thought it is told no longer counts, the type says it (the plugin's readInForce). */
export function styleByType(fit: WorldFit, draft: FitDraft): boolean {
  const story = withDraft(fit, draft).story
  return !draft.read && !!fit.read?.type && fit.read.by !== 'player' && story?.by === 'player' && story.type !== fit.read.type
}

/** What this scene can carry, and what sets the limit. */
export function carriesLine(t: T, fit: Pick<WorldFit, 'max' | 'why'>): string {
  if (!fit.max) return t('world.fit.carries.none')
  if (fit.why && fit.why !== 'scene') return t(`world.fit.why.${fit.why}` as MsgKey)
  return t(`world.fit.carries.${fit.max}` as MsgKey)
}

/** One line of the log. Never what an event is: only its size, what it was for and what became of it. */
export function fitLine(t: T, r: WorldFitLine): string {
  const at = r.kind ? `${kindName(t, r.kind)}: ` : ''
  const size = r.size ? sizeName(t, r.size) : ''
  if (r.src === 'read') return r.what === 'read' && r.lean ? t('world.fit.log.read', { type: storyName(t, r.lean) }) : t('world.fit.log.readFailed')
  if (r.src === 'later') return at + t(r.what === 'old' ? 'world.fit.log.old' : 'world.fit.log.dropped')
  if (r.src === 'event') {
    if (r.what === 'parked') return at + t('world.fit.log.waits')
    return at + t(r.what === 'seed' ? 'world.fit.log.seed' : 'world.fit.log.land', { size: size || t('world.fit.log.event') })
  }
  if (r.src === 'life' || r.src === 'cast') {
    const who = r.src === 'life' ? t('world.fit.log.life') : t('world.fit.log.cast', { who: r.who ?? '' })
    if (r.what !== 'smaller' || !r.was) return `${at}${who}, ${size}`
    return `${at}${who}, ${t('world.fit.log.smaller', { size, was: sizeName(t, r.was), why: t(`world.fit.short.${r.why ?? 'scene'}` as MsgKey) })}`
  }
  const drew = r.draw === 'keep' ? t('world.fit.log.keep') : t('world.fit.log.drew', { size: r.draw === 'none' || !r.draw ? t('world.size.none') : sizeName(t, r.draw) })
  const about = r.draw && r.draw !== 'none' && r.draw !== 'keep'
    ? [r.gives ? t(`world.gives.${r.gives}` as MsgKey) : '', r.lean ? storyName(t, r.lean) : '', r.who ? r.who : ''].filter(Boolean).join(', ')
    : ''
  const got = r.what === 'sent' ? t('world.fit.log.sent', { size })
    : r.what === 'parked' ? t('world.fit.log.parked')
      : r.what === 'skipped' ? t('world.fit.log.skipped', { size })
        : r.what === 'none' && r.draw !== 'none' ? t('world.fit.log.nothing') : ''
  return `${at}${drew}${about ? ` (${about})` : ''}${got ? `; ${got}` : ''}`
}

/** A labelled block: the name, the control under it, one muted line. */
function Block({ id, label, hint, children }: { id: string; label: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <span id={id} className="text-body font-semibold">{label}</span>
      {children}
      <p className="text-caption text-muted-foreground" aria-live="polite">{hint}</p>
    </div>
  )
}

const AUTO = 'auto'

/** A genre of the user's own: its name and what it is, for every chat. */
function GenreDialog({ genre, listed, near, onClose, onSaved, onDeleted }: {
  genre: { id?: string; name: string; text: string }
  listed: boolean
  near: WorldStoryType[]
  onClose: () => void
  onSaved: (g: WorldGenre, near: WorldStoryType[]) => void
  onDeleted: () => void
}) {
  const t = useT()
  const [name, setName] = useState(genre.name)
  const [text, setText] = useState(genre.text)
  const [busy, setBusy] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const remove = async () => {
    if (!(await confirm({ title: t('world.fit.genreDeleteAsk', { name: genre.name }), description: t('world.fit.genreDeleteHint'), actionLabel: t('world.fit.genreDelete'), destructive: true }))) return
    await run(async () => { await deleteWorldGenre(genre.id!); onDeleted() })
  }
  const run = async (act: () => Promise<void>) => {
    setBusy(true)
    try { await act(); onClose() } catch (e) { toast.error(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="fit-genre">
        <DialogHeader><DialogTitle>{t(listed ? 'world.fit.genreEdit' : 'world.fit.genreAdd')}</DialogTitle></DialogHeader>
        <label className="flex flex-col gap-1 text-body">
          <span className="font-medium">{t('world.fit.genreName')}</span>
          <Input value={name} maxLength={WORLD_GENRE_NAME} className="max-md:h-11" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-body">
          <span className="font-medium">{t('world.fit.genreText')}</span>
          <Textarea value={text} maxLength={WORLD_GENRE_TEXT} rows={6} placeholder={t('world.fit.genrePlaceholder')} onChange={(e) => setText(e.target.value)} />
        </label>
        <p className="text-caption text-muted-foreground">{t('world.fit.genreHint')}</p>
        <DialogFooter>
          {listed && <Button variant="outline" className="max-md:h-11 sm:mr-auto" disabled={busy} onClick={() => void remove()}>{t('world.fit.genreDelete')}</Button>}
          <Button variant="outline" className="max-md:h-11" onClick={onClose}>{t('home.cancel')}</Button>
          <Button className="max-md:h-11" disabled={busy || !name.trim()} onClick={() => void run(async () => onSaved((await saveWorldGenre({ ...(listed ? { id: genre.id } : {}), name: name.trim(), text: text.trim() })).genre, near))}>{t('world.secret.save')}</Button>
        </DialogFooter>
        {confirmDialog}
      </DialogContent>
    </Dialog>
  )
}

/** What the story is about and how it is told, in the player's words: a correction, an addition, or written before the DM reads. */
function ReadDialog({ read, onClose, onSave }: { read: { about: string; style: string }; onClose: () => void; onSave: (read: { about: string; style: string }) => void }) {
  const t = useT()
  const [about, setAbout] = useState(read.about)
  const [style, setStyle] = useState(read.style)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="fit-read-edit">
        <DialogHeader><DialogTitle>{t('world.fit.read')}</DialogTitle></DialogHeader>
        <label className="flex flex-col gap-1 text-body">
          <span className="font-medium">{t('world.fit.readAbout')}</span>
          <Textarea value={about} maxLength={600} rows={4} onChange={(e) => setAbout(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-body">
          <span className="font-medium">{t('world.fit.readStyle')}</span>
          <Textarea value={style} maxLength={600} rows={4} onChange={(e) => setStyle(e.target.value)} />
        </label>
        <p className="text-caption text-muted-foreground">{t('world.fit.readEditHint')}</p>
        <DialogFooter>
          <Button variant="outline" className="max-md:h-11" onClick={onClose}>{t('home.cancel')}</Button>
          <Button className="max-md:h-11" onClick={() => { onSave({ about: about.trim(), style: style.trim() }); onClose() }}>{t('world.secret.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function FitCard({ chatId, view, save, on }: {
  chatId: string
  view: WorldView & { fit: WorldFit }
  save: (patch: Partial<WorldView['settings']>) => Promise<unknown>
  /** the DM is on for this chat (off = the card is dimmed and its controls are disabled) */
  on: boolean
}) {
  const t = useT()
  const relativeTime = useRelativeTime()
  const fit = view.fit
  const [log, setLog] = useState<WorldFitLine[] | null>(null)
  // what was just picked shows at once, while the save is on its way (a loaded engine answers in seconds)
  const [draft, setDraft] = useState<FitDraft>({})
  const [reading, setReading] = useState(false)
  const [editing, setEditing] = useState(false)
  // the genre in the dialog: an empty one = a new one
  const [genre, setGenre] = useState<{ id?: string; name: string; text: string } | null>(null)
  const [confirm, confirmDialog] = useConfirm()
  const lang = resolveLanguage(useApp((s) => s.settings.language))
  const saves = useRef(0)
  const events = view.settings.level !== 'chronicler'
  const stamp = `${view.lastRunAt ?? 0}|${view.usage.runs}|${view.eventStage ?? ''}|${view.eventWaiting}|${fit.later}|${fit.kind}|${fit.read?.at ?? 0}`

  const load = useCallback(() => {
    loadWorldFit(chatId).then((r) => setLog(r.log)).catch(() => setLog([]))
  }, [chatId])
  useEffect(() => { load() }, [load, stamp])

  const put = async (patch: Parameters<typeof saveWorldFit>[1]) => {
    const turn = ++saves.current
    setDraft((d) => ({ ...d, ...patch }))
    try {
      const r = await saveWorldFit(chatId, patch)
      if (turn === saves.current) setLog(r.log)
      await loadWorld(chatId)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      // a later pick is still being saved: its own answer clears the draft
      if (turn === saves.current) setDraft({})
    }
  }
  const flip = async (v: boolean) => {
    const turn = ++saves.current
    setDraft((d) => ({ ...d, on: v }))
    await save({ fit: v })
    if (turn === saves.current) setDraft({})
  }

  const told = toldBy(fit, draft)
  const mine = told?.by === 'player'
  const byType = styleByType(fit, draft)
  const readAgain = async () => {
    if (mine && !(await confirm({ title: t('world.fit.readAgain'), description: t('world.fit.readReplace'), actionLabel: t('world.fit.readAgain') }))) return
    setReading(true)
    const r = await readStory(chatId, LANG_ENGLISH[lang], true)
    if (!r.ok) toast.error(r.error ?? t('world.fit.log.readFailed'))
    setReading(false)
    load()
  }

  const autoKind = fit.sensorKind ? t('world.fit.auto', { kind: kindName(t, fit.sensorKind) })
    : fit.dmKind ? t('world.fit.autoDm', { kind: kindName(t, fit.dmKind) }) : t('world.fit.autoNone')
  const auto = fit.autoStory
  const autoStory = auto ? t(auto.by === 'dm' ? 'world.fit.storyDm' : 'world.fit.storyCard', { type: storyName(t, auto.type) }) : t('world.fit.storyNone')
  const works = draft.on ?? fit.on
  const live = on && works
  const now = withDraft(fit, draft)
  const pickedKind = now.by === 'player' && now.kind ? now.kind : AUTO
  const story = now.story
  const summary = fitSummary(t, { ...fit, ...now })
  const near = story?.near ?? []
  // a genre taken off the list stays in the choice of the chat that plays it
  const genres = [...(fit.genres ?? []), ...(story?.own && !fit.genres?.some((g) => g.id === story.own!.id) ? [story.own] : [])]

  return (
    <Section
      variant="tinted"
      tone="teal"
      icon={FilmSlate}
      id="fit"
      title={t('world.fit.title')}
      chips={summary ? [summary] : []}
      dimmed={!on}
      note={!on ? t('world.fit.offNote') : !works ? t('world.fit.offHere') : events ? undefined : t('world.fit.noEvents')}
    >
      <SettingRow label={t('world.fit.on')} info={t('world.fit.onHint')}>
        <Switch checked={works} disabled={!on} onCheckedChange={(v) => void flip(v)} aria-label={t('world.fit.on')} />
      </SettingRow>
      <Block id="fit-kind" label={t('world.fit.kind')} hint={events && live && draft.kind === undefined ? `${carriesLine(t, fit)} ${t('world.fit.kindHint')}` : t('world.fit.kindHint')}>
        <Select
          value={pickedKind}
          onValueChange={(v) => v && void put({ kind: v === AUTO ? '' : (v as WorldSceneKind) })}
          disabled={!live}
        >
          <SelectTrigger className="w-full max-md:data-[size=default]:h-11" aria-labelledby="fit-kind" data-testid="fit-kind">
            <SelectValue>{(v: string) => (v === AUTO ? autoKind : kindName(t, v))}</SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="max-h-80">
            <SelectItem value={AUTO}>{autoKind}</SelectItem>
            {WORLD_KIND_GROUPS.map(([group, kinds]) => (
              <SelectGroup key={group}>
                <SelectLabel>{t(`world.kinds.${group}` as MsgKey)}</SelectLabel>
                {kinds.map((k) => <SelectItem key={k} value={k}>{kindName(t, k)}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </Block>
      <Block id="fit-story" label={t('world.fit.story')} hint={t('world.fit.storyHint')}>
        <Select
          value={story?.by !== 'player' ? AUTO : story.own ? OWN + story.own.id : story.type}
          onValueChange={(v) => {
            const own = v?.startsWith(OWN) ? genres.find((g) => OWN + g.id === v) : undefined
            if (own) void put({ story: { type: 'own', own } })
            else if (v && !v.startsWith(OWN)) void put({ story: v === AUTO ? null : { type: v as WorldStoryType } })
          }}
          disabled={!live}
        >
          <SelectTrigger className="w-full max-md:data-[size=default]:h-11" aria-labelledby="fit-story" data-testid="fit-story">
            <SelectValue>{(v: string) => (v === AUTO ? autoStory : v.startsWith(OWN) ? genres.find((g) => OWN + g.id === v)?.name ?? t('world.type.own') : storyName(t, v))}</SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="max-h-80">
            <SelectItem value={AUTO}>{autoStory}</SelectItem>
            {WORLD_STORY_TYPES.map((x) => <SelectItem key={x} value={x}>{storyName(t, x)}</SelectItem>)}
            {genres.length > 0 && (
              <SelectGroup>
                <SelectLabel>{t('world.fit.genres')}</SelectLabel>
                {genres.map((g) => <SelectItem key={g.id} value={OWN + g.id}>{g.name}</SelectItem>)}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="max-md:h-11" disabled={!live} onClick={() => setGenre({ name: '', text: '' })} data-testid="fit-genre-add">{t('world.fit.genreAdd')}</Button>
          {story?.own && <Button variant="outline" size="sm" className="max-md:h-11" disabled={!live} onClick={() => setGenre(story.own!)} data-testid="fit-genre-edit">{t('world.fit.genreEdit')}</Button>}
        </div>
        {genre && (
          <GenreDialog
            genre={genre}
            listed={!!fit.genres?.some((g) => g.id === genre.id)}
            onClose={() => setGenre(null)}
            onSaved={(own, near) => void put({ story: { type: 'own', own, near } })}
            onDeleted={() => void loadWorld(chatId)}
            near={story?.own && story.own.id === genre.id ? story.near : []}
          />
        )}
      </Block>
      {fit.canRead && works && (
        <div className="flex flex-col gap-2 px-4 py-3" data-testid="fit-read">
          <span className="text-body font-semibold">{t('world.fit.read')}</span>
          {told?.about && <p className="whitespace-pre-line break-words text-body"><span className="text-muted-foreground">{t('world.fit.readAbout')}:</span> {told.about}</p>}
          {byType && <p className="break-words text-body"><span className="text-muted-foreground">{t('world.fit.readStyle')}:</span> {t('world.fit.readByType')}</p>}
          {!byType && told?.style && <p className="whitespace-pre-line break-words text-body"><span className="text-muted-foreground">{t('world.fit.readStyle')}:</span> {told.style}</p>}
          <p className="text-caption text-muted-foreground">{t(mine ? 'world.fit.readMine' : told ? 'world.fit.readHint' : 'world.fit.readNone')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="max-md:h-11" disabled={!live || reading} onClick={() => setEditing(true)}>{t('world.fit.readEdit')}</Button>
            <Button variant="outline" size="sm" className="max-md:h-11" disabled={!live || reading} onClick={() => void readAgain()}>
              {t(reading ? 'world.fit.readBusy' : told ? 'world.fit.readAgain' : 'world.fit.readNow')}
            </Button>
          </div>
          {confirmDialog}
          {editing && <ReadDialog read={{ about: told?.about ?? '', style: byType ? '' : told?.style ?? '' }} onClose={() => setEditing(false)} onSave={(read) => void put({ read })} />}
        </div>
      )}
      {story && story.type !== 'any' && (
        <Block id="fit-near" label={t('world.fit.near')} hint={t('world.fit.nearHint', { n: WORLD_NEAR_MAX })}>
          <div role="group" aria-labelledby="fit-near" className="flex flex-wrap gap-1.5" data-testid="fit-near">
            {WORLD_STORY_TYPES.filter((x) => x !== story.type && x !== 'any').map((x) => {
              const pressed = near.includes(x)
              return (
                <ToggleChip
                  key={x}
                  tone="teal"
                  pressed={pressed}
                  disabled={!live || (!pressed && near.length >= WORLD_NEAR_MAX)}
                  onPressedChange={(v) => void put({ story: { type: story.type, ...(story.own ? { own: story.own } : {}), near: v ? [...near, x] : near.filter((y) => y !== x) } })}
                >
                  {storyName(t, x)}
                </ToggleChip>
              )
            })}
          </div>
        </Block>
      )}
      {events && works && fit.later && <p className="px-4 py-3 text-body" data-testid="fit-later">{t('world.fit.later')}</p>}
      {events && (
        <div data-testid="fit-log">
          <Fold id="fit-log" title={t('world.fit.log')} summary={log === null ? t('chats.panel.loading') : log.length ? fitLine(t, log[0]!) : t('world.fit.log.empty')} flat>
            <div className="flex flex-col gap-1 px-4 py-2">
              {log?.length === 0 && <p className="text-caption text-muted-foreground">{t('world.fit.log.empty')}</p>}
              {!!log?.length && (
                <ul className="flex flex-col gap-1 text-caption">
                  {log.map((r, i) => (
                    <li key={`${r.at}-${i}`} className="break-words text-foreground">
                      {fitLine(t, r)} <span className="text-muted-foreground">· {relativeTime(r.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Fold>
        </div>
      )}
    </Section>
  )
}
